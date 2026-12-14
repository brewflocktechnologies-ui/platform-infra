#!/usr/bin/env bash
# S3 checks against the local SeaweedFS: upload, download, list, delete, and that wrong or no keys are refused.
source "$(dirname "$0")/lib.sh"

endpoint="http://127.0.0.1:$(val S3_PORT || true)"
[ "$endpoint" != "http://127.0.0.1:" ] || endpoint="http://127.0.0.1:8333"
bucket="$(val S3_BUCKET)"; bucket="${bucket:-platform-attachments}"
user="$(val S3_ACCESS_KEY):$(val S3_SECRET_KEY)"
key="verify/$(date +%s).txt"
body="storage check $(date +%s)"
failed=0

s3() { curl -s --aws-sigv4 aws:amz:us-east-1:s3 --user "$user" -H 'x-amz-content-sha256: UNSIGNED-PAYLOAD' "$@"; }
code() { s3 -o /dev/null -w '%{http_code}' "$@"; }
check() { if [ "$2" = "$3" ]; then echo "PASS  $1"; else echo "FAIL  $1 (expected $3, got $2)"; failed=1; fi; }

check "upload" "$(code -X PUT --data-binary "$body" "$endpoint/$bucket/$key")" 200
check "download returns the same bytes" "$(s3 "$endpoint/$bucket/$key")" "$body"
check "list shows the object" "$(s3 "$endpoint/$bucket?list-type=2&prefix=verify/" | grep -c "$key" || true)" 1
check "no credentials are refused" "$(curl -s -o /dev/null -w '%{http_code}' "$endpoint/$bucket/$key")" 403
check "wrong secret is refused" "$(user="$(val S3_ACCESS_KEY):wrong" code "$endpoint/$bucket/$key")" 403
check "delete" "$(code -X DELETE "$endpoint/$bucket/$key")" 204
check "deleted object is gone" "$(code "$endpoint/$bucket/$key")" 404
exit $failed
