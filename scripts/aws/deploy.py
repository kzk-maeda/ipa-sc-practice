"""Release one main revision using the existing Terraform-managed ECS configuration."""
import os
import re
import subprocess

import boto3


def release_image(ecr, registry, stack, sha):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise ValueError("Expected a full Git commit SHA")
    repository = f"{registry}/{stack}"

    def lookup():
        details = ecr.describe_images(repositoryName=stack, imageIds=[{"imageTag": sha}])
        digest = details["imageDetails"][0]["imageDigest"]
        if not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            raise ValueError("Invalid digest returned by ECR")
        return f"{repository}@{digest}"

    try:
        return lookup()
    except ecr.exceptions.ImageNotFoundException:
        subprocess.run(["docker", "buildx", "build", "--platform", "linux/amd64", "--provenance=false",
                        "--push", "--tag", f"{repository}:{sha}", "."], check=True)
    return lookup()


def get_service(ecs, stack):
    result = ecs.describe_services(cluster=stack, services=[stack])
    if result["failures"] or len(result["services"]) != 1 or result["services"][0]["status"] != "ACTIVE":
        raise RuntimeError(f"Cannot find active ECS service {stack}")
    return result["services"][0]


def task_revision(ecs, source, container_name, image):
    response = ecs.describe_task_definition(taskDefinition=source, include=["TAGS"])
    task = response["taskDefinition"]
    container, = (c for c in task["containerDefinitions"] if c["name"] == container_name)
    if container["image"] == image:
        return task["taskDefinitionArn"]
    container["image"] = image
    # Copy the full definition, including sidecars, secrets references, task roles
    # and platform settings. The describe response also contains read-only fields.
    writable = ecs.meta.service_model.operation_model("RegisterTaskDefinition").input_shape.members
    definition = {k: v for k, v in task.items() if k in writable}
    tags = [tag for tag in response.get("tags", []) if not tag["key"].lower().startswith("aws:")]
    if tags:
        definition["tags"] = tags
    return ecs.register_task_definition(**definition)["taskDefinition"]["taskDefinitionArn"]


def deploy(ecs, stack, image):
    service = get_service(ecs, stack)
    migration = task_revision(ecs, stack + "-migration", "migration", image)
    result = ecs.run_task(cluster=stack, taskDefinition=migration, count=1, launchType="FARGATE",
                          networkConfiguration=service["networkConfiguration"])
    if result["failures"] or len(result["tasks"]) != 1:
        raise RuntimeError(f"Could not start migration: {result['failures']}")
    task = result["tasks"][0]["taskArn"]
    print(f"Waiting for migration {task}", flush=True)
    ecs.get_waiter("tasks_stopped").wait(cluster=stack, tasks=[task], WaiterConfig={"Delay": 10, "MaxAttempts": 120})
    stopped = ecs.describe_tasks(cluster=stack, tasks=[task])
    if stopped["failures"] or len(stopped["tasks"]) != 1:
        raise RuntimeError(f"Could not read migration result for {task}")
    finished = stopped["tasks"][0]
    migration_container, = (c for c in finished["containers"] if c["name"] == "migration")
    if migration_container.get("exitCode") != 0 or finished.get("stopCode") != "EssentialContainerExited":
        raise RuntimeError(f"Migration failed for {task}: {finished.get('stoppedReason')}")

    # Use the serving revision as the template; a failed release may have left
    # newer unused revisions in the family. Scaling remains owned by the service.
    service = get_service(ecs, stack)
    revision = task_revision(ecs, service["taskDefinition"], "study", image)
    if revision != service["taskDefinition"]:
        ecs.update_service(cluster=stack, service=stack, taskDefinition=revision)
    print(f"Waiting for service {stack} at {revision}", flush=True)
    ecs.get_waiter("services_stable").wait(cluster=stack, services=[stack], WaiterConfig={"Delay": 15, "MaxAttempts": 80})
    service = get_service(ecs, stack)
    # A successful circuit-breaker rollback also satisfies the ECS stability waiter.
    if service["taskDefinition"] != revision:
        raise RuntimeError(f"Expected {revision} after rollout, found {service['taskDefinition']}")
    print(f"Released {image} to {stack} (desired count {service['desiredCount']})", flush=True)


if __name__ == "__main__":
    target = os.environ["DEPLOY_STACK"]
    region = os.environ["AWS_REGION"]
    image = release_image(boto3.client("ecr", region_name=region), os.environ["ECR_REGISTRY"],
                          target, os.environ["GITHUB_SHA"])
    deploy(boto3.client("ecs", region_name=region), target, image)
