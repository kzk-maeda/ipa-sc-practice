"""Manage one expiring Aurora branch per pull request using the RDS control plane."""
import argparse
import os
import time

import boto3


def reconcile(rds, cluster, number, closed):
    name = f"pr-{number}"
    key = {"DBClusterIdentifier": cluster, "BranchName": name}
    for _ in range(120):
        try:
            branches = rds.describe_branches(**key)["Branches"]
        except rds.exceptions.BranchNotFoundFault:
            branches = []
        if not branches:
            if closed:
                return
            try:
                rds.create_branch(SourceDBClusterIdentifier=cluster, BranchName=name,
                                  TtlSeconds=86400, ScalingConfiguration={"MaxCapacity": 2})
            except rds.exceptions.BranchAlreadyExistsFault:
                pass
        else:
            branch = branches[0]
            state = branch["Status"]
            if state == "available" and not closed:
                print(branch["Endpoint"])
                return
            if closed and state not in ("creating", "deleting"):
                try:
                    rds.delete_branch(**key)
                except rds.exceptions.BranchNotFoundFault:
                    return
            elif state not in ("creating", "deleting"):
                raise RuntimeError(f"{name}: {state}")
        time.sleep(5)
    raise TimeoutError(f"Timed out waiting for {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["open", "close"])
    parser.add_argument("number", type=int)
    args = parser.parse_args()
    if args.number < 1:
        parser.error("PR number must be positive")
    reconcile(boto3.client("rds", region_name="us-east-2"), os.environ["AURORA_CLUSTER"],
              args.number, args.action == "close")
