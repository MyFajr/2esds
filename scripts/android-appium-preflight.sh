#!/usr/bin/env bash
set -euo pipefail

evidence_dir="artifacts/android-appium-preflight"
mkdir -p "$evidence_dir"

adb devices -l | tee "$evidence_dir/adb-devices.txt"
adb shell getprop ro.build.version.release | tee "$evidence_dir/android-version.txt"
adb shell getprop ro.product.model | tee "$evidence_dir/android-model.txt"

appium --address 127.0.0.1 --port 4723 > "$evidence_dir/appium-server.log" 2>&1 &
APPIUM_PID=$!
echo "$APPIUM_PID" > "$evidence_dir/appium.pid"
trap 'kill "$APPIUM_PID" 2>/dev/null || true' EXIT

ready=0
for attempt in $(seq 1 60); do
    if curl --silent --fail http://127.0.0.1:4723/status > "$evidence_dir/appium-status.json"; then
        ready=1
        break
    fi
    sleep 2
done

if [ "$ready" -ne 1 ]; then
    cat "$evidence_dir/appium-server.log"
    exit 1
fi

cat > "$evidence_dir/session-create-request.json" <<'JSON'
{
  "capabilities": {
    "alwaysMatch": {
      "platformName": "Android",
      "appium:automationName": "UiAutomator2",
      "appium:deviceName": "emulator-5554",
      "appium:appPackage": "com.android.settings",
      "appium:appActivity": ".Settings",
      "appium:noReset": true,
      "appium:newCommandTimeout": 60
    },
    "firstMatch": [{}]
  }
}
JSON

curl --silent --show-error --fail \
    -X POST http://127.0.0.1:4723/session \
    -H 'Content-Type: application/json' \
    -d @"$evidence_dir/session-create-request.json" \
    > "$evidence_dir/session-create.json"

SESSION_ID="$(node -e "const r=require('./$evidence_dir/session-create.json'); process.stdout.write(r.value?.sessionId || r.sessionId || '')")"
test -n "$SESSION_ID"
echo "$SESSION_ID" > "$evidence_dir/session-id.txt"

curl --silent --show-error --fail \
    -X DELETE "http://127.0.0.1:4723/session/$SESSION_ID" \
    > "$evidence_dir/session-delete.json"

echo "ANDROID_EMULATOR_READY=1" | tee "$evidence_dir/result.txt"
echo "APPIUM_SERVER_READY=1" | tee -a "$evidence_dir/result.txt"
echo "UIAUTOMATOR2_SESSION_CREATED_AND_CLOSED=1" | tee -a "$evidence_dir/result.txt"
