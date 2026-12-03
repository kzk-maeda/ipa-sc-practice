"""Validate lifecycle calls against the RDS SDK service model without an AWS account."""
import importlib.util
from pathlib import Path
import unittest
from unittest.mock import patch

import boto3
from botocore.stub import Stubber

spec = importlib.util.spec_from_file_location(
    "pr_branch", Path(__file__).resolve().parents[1] / "scripts/aws/pr-branch.py")
pr_branch = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pr_branch)


class BranchLifecycleTest(unittest.TestCase):
    def test_open_reuse_close_and_repeat(self):
        client = boto3.client("rds", region_name="us-east-2",
                              aws_access_key_id="fixture", aws_secret_access_key="fixture")
        key = {"DBClusterIdentifier": "study", "BranchName": "pr-42"}
        ready = {"Branches": [{"BranchName": "pr-42", "Status": "available", "Endpoint": "test.invalid"}]}
        with Stubber(client) as stub, patch.object(pr_branch.time, "sleep"):
            stub.add_client_error("describe_branches", "BranchNotFound", expected_params=key)
            stub.add_response("create_branch", {}, {"SourceDBClusterIdentifier": "study", "BranchName": "pr-42",
                                                    "TtlSeconds": 86400, "ScalingConfiguration": {"MaxCapacity": 2}})
            stub.add_response("describe_branches", ready, key)
            pr_branch.reconcile(client, "study", 42, False)
            stub.add_response("describe_branches", ready, key)
            pr_branch.reconcile(client, "study", 42, False)
            stub.add_response("describe_branches", ready, key)
            stub.add_response("delete_branch", {}, key)
            stub.add_response("describe_branches", {"Branches": []}, key)
            pr_branch.reconcile(client, "study", 42, True)
            stub.add_response("describe_branches", {"Branches": []}, key)
            pr_branch.reconcile(client, "study", 42, True)
            stub.assert_no_pending_responses()


if __name__ == "__main__":
    unittest.main()
