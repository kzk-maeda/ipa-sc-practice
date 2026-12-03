#!/usr/bin/env bash
# Run the packaged migrations on the parent, or on an existing PR branch.
set -euo pipefail
cd "$(dirname "$0")/../.."
export AWS_REGION=us-east-2
tf=(terraform -chdir=infra/aws)
cluster=$("${tf[@]}" output -raw ecs_cluster)
args=(--cluster "$cluster" --launch-type FARGATE --task-definition "$("${tf[@]}" output -raw migration_task)"
  --network-configuration "$("${tf[@]}" output -json task_network)")
if [[ $# -gt 0 ]]; then
  [[ $# -eq 1 && $1 =~ ^[1-9][0-9]*$ ]] || { echo 'Expected a PR number' >&2; exit 2; }
  endpoint=$(aws rds describe-branches --db-cluster-identifier "$("${tf[@]}" output -raw db_cluster)" \
    --branch-name "pr-$1" --query "Branches[?Status=='available'].Endpoint | [0]" --output text)
  [[ -n "$endpoint" && "$endpoint" != None ]] || { echo 'Branch is not ready' >&2; exit 1; }
  args+=(--overrides "$(jq -nc --arg host "$endpoint" '{containerOverrides:[{name:"migration",environment:[{name:"PGHOST",value:$host}]}]}')")
fi
task=$(aws ecs run-task "${args[@]}" --output json | jq -er 'if (.failures|length)>0 then error(.failures|tostring) else .tasks[0].taskArn // error("no task") end')
aws ecs wait tasks-stopped --cluster "$cluster" --tasks "$task"
aws ecs describe-tasks --cluster "$cluster" --tasks "$task" --output json |
  jq -e '.tasks[0].containers[] | select(.name=="migration") | .exitCode == 0'
