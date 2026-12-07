"""Exercise deployment gates without AWS credentials or publishing images."""
import importlib.util
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from botocore.session import Session

spec = importlib.util.spec_from_file_location("release", Path(__file__).parents[1] / "scripts/aws/deploy.py")
release = importlib.util.module_from_spec(spec)
spec.loader.exec_module(release)
IMAGE = "registry/study@sha256:" + "1" * 64
SHA = "a" * 40


class ImageMissing(Exception):
    pass


class ImageTests(unittest.TestCase):
    @patch.object(release.subprocess, "run")
    def test_build_once_and_reuse_immutable_sha_on_retry(self, build):
        ecr = MagicMock()
        ecr.exceptions.ImageNotFoundException = ImageMissing
        image = {"imageDetails": [{"imageDigest": IMAGE.split("@")[1]}]}
        ecr.describe_images.side_effect = [ImageMissing(), image, image]
        for _ in range(2):
            self.assertEqual(release.release_image(ecr, "registry", "study", SHA), IMAGE)
        build.assert_called_once_with(["docker", "buildx", "build", "--platform", "linux/amd64", "--provenance=false",
                                      "--push", "--tag", "registry/study:" + SHA, "."], check=True)


class DeploymentTests(unittest.TestCase):
    def setUp(self):
        self.ecs = MagicMock()
        self.ecs.meta.service_model = Session().get_service_model("ecs")
        self.network = {"awsvpcConfiguration": {"subnets": ["subnet-test"], "securityGroups": ["sg-test"]}}
        self.active = "study:1"

        def service(**kwargs):
            return {"failures": [], "services": [{"status": "ACTIVE", "taskDefinition": self.active,
                     "networkConfiguration": self.network, "desiredCount": 0}]}

        def definition(taskDefinition, include):
            migration = taskDefinition == "study-migration"
            family = "study-migration" if migration else "study"
            containers = [{"name": "migration" if migration else "study", "image": "old"}]
            if not migration:
                containers.append({"name": "cloudflared", "image": "tunnel", "secrets": [{"name": "TUNNEL_TOKEN", "valueFrom": "secret-arn"}]})
            return {"taskDefinition": {"taskDefinitionArn": family + ":1", "family": family, "containerDefinitions": containers,
                    "taskRoleArn": "role", "status": "ACTIVE"}, "tags": [{"key": "stage", "value": "test"}]}

        self.ecs.describe_services.side_effect = service
        self.ecs.describe_task_definition.side_effect = definition
        self.ecs.register_task_definition.side_effect = lambda **kw: {"taskDefinition": {"taskDefinitionArn": kw["family"] + ":2"}}
        self.ecs.run_task.return_value = {"failures": [], "tasks": [{"taskArn": "task"}]}
        self.ecs.describe_tasks.return_value = {"failures": [], "tasks": [{"stopCode": "EssentialContainerExited",
                                               "containers": [{"name": "migration", "exitCode": 0}]}]}
        self.ecs.update_service.side_effect = lambda **kw: setattr(self, "active", kw["taskDefinition"])

    def test_waits_for_migration_and_preserves_tunnel_and_scaling(self):
        release.deploy(self.ecs, "study", IMAGE)
        self.ecs.run_task.assert_called_once_with(cluster="study", count=1, launchType="FARGATE",
                                                 taskDefinition="study-migration:2", networkConfiguration=self.network)
        migration, application = [call.kwargs for call in self.ecs.register_task_definition.call_args_list]
        self.assertEqual(migration["containerDefinitions"][0]["image"], IMAGE)
        self.assertEqual(application["containerDefinitions"][0]["image"], IMAGE)
        self.assertEqual(application["containerDefinitions"][1]["secrets"][0]["valueFrom"], "secret-arn")
        self.assertEqual(application["tags"], [{"key": "stage", "value": "test"}])
        self.assertEqual(application["taskRoleArn"], "role")
        self.assertNotIn("status", application)
        self.ecs.update_service.assert_called_once_with(cluster="study", service="study", taskDefinition="study:2")
        calls = [call[0] for call in self.ecs.mock_calls]
        self.assertLess(calls.index("describe_tasks"), calls.index("update_service"))

    def test_failed_migration_keeps_service_untouched(self):
        self.ecs.describe_tasks.return_value["tasks"][0]["containers"][0]["exitCode"] = 1
        with self.assertRaisesRegex(RuntimeError, "Migration failed"):
            release.deploy(self.ecs, "study", IMAGE)
        self.ecs.update_service.assert_not_called()
        self.assertEqual(self.ecs.register_task_definition.call_count, 1)

    def test_rollback_is_not_reported_as_deployed(self):
        self.ecs.update_service.side_effect = None
        with self.assertRaisesRegex(RuntimeError, "after rollout"):
            release.deploy(self.ecs, "study", IMAGE)


if __name__ == "__main__":
    unittest.main()
