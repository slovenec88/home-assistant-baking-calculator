# Bake on Android

The Android application ID is `com.juringari.bake` (package URI `package:com.juringari.bake`). Builds before version code 31 install separately. Transfer saved recipes by link before uninstalling the old app. Timers, permissions and preferences do not migrate.
Bake for Android includes the dough calculator, guided steps and videos in the APK. Android schedules the alarms locally, even when the calculator is closed. The website and APK have separate local storage. To transfer a recipe, copy its Bake link and use **Recipes → Import link**. Anyone with the link can read its contents. Importing shows a preview and never starts timers.

## Build

Use JDK 21, Android SDK Platform 36 and Build Tools 36.0.0. Set ANDROID_HOME and BAKE_KEYSTORE, then supply BAKE_PASSWORD through the environment and run `bash android/build.sh`. Output is in android/build/Bake.apk. Keep the signing key private and use the same key with an increased versionCode for updates.

## Alarm recovery

The main alarm uses the wall clock. An independent elapsed-time wakeup is requested 20 seconds later, subject to Android scheduling. Both deliveries check the current timer before starting audio. Bake checks for missed alarms on resume and every three seconds while open. The countdown notification expires at the deadline.

**Settings → Alarm duration → 30 s every 5 min** repeats until silenced or stopped. The test alarm plays once. Check **Alarm log** for delivery, playback requests, volume, interruption filter and failures. The most recent 60 events stay on the device. Playback start does not prove that the sound was audible.

On a device, test two overlapping timers while locked, a clock correction during a repeat gap, silence from the updated notification, a restart, and revoking then restoring exact alarm access. The active timer must take priority over a waiting repeat.

## First timer

When a timer needs access, Bake explains the missing setting before opening Android’s permission prompt or the corresponding system screen. After returning, confirm the original timer or dismiss the guide. The pending start is kept in memory only. If Android restarts Bake during setup, start the timer again. Live Updates and Do Not Disturb are optional. Settings → Alarms & test also lets you check the alarm volume and run a 30-second test.

After building, unpack the APK into a temporary directory. Run `node --test android/test/permissions.cjs` with ASSETS set to its extracted assets directory, CHROMIUM set to the browser executable and playwright-core installed. This simulates Android responses and does not replace the device checks below.

## Phone checks before relying on alarms

- Android 8.1 or later with an up-to-date WebView. In **Settings → Alarms & test** allow alarms and reminders and notifications. Turn up alarm volume. Allow alarms in Do Not Disturb.
- Start the 30-second test. Lock the screen with Do Not Disturb on. Check that sound and vibration work without opening an activity. Tap the notification to reach the right timer. Test each reminder interval and automatic silence after the selected duration. Verify that **Silence** stops sound and vibration while keeping the step open. A second timer should still ring.
- Start rest and fold together, close the app normally and check that cancelling one leaves the other scheduled. Reboot with a pending test, then check delivery before and after unlocking.
- Test with airplane mode and battery saver. Force stopping Bake, revoking permissions, restrictive device settings or powering off can prevent alerts. For a critical deadline use **Open in Clock** and confirm the independent timer there. Cancel it separately.

## Batches and timers

- The timer suggests the saved recipe matching the active ingredients and proofing choices. Edit the name to distinguish batches. Choose **All steps** for timers outside the current plan.
- Open Baking and choose Add timer or tap a step in the guided bake. Drag the ruler to change the duration, or type the hours and minutes. Each batch can have multiple independent timers, including repeated phases. Tap a running timer for actions. Timers run up to 72 hours.
- Set one to six folds. Confirm each fold to schedule the next interval from that moment. Setting a reminder for later retains the fold number. Ending folds leaves the dough rest running.
- The ongoing notification counts down to the earliest timer. Tap it for all timers. On supported Android 16+ devices, allow Live Updates for the status chip. The system controls promotion and dismissal.
- Test reboot with a pending fold and a longer rest. Confirm the original deadlines and fold number after restart. Choose a reminder interval and reboot again. Verify the next fold uses the original interval. A missed alarm is scheduled shortly after startup.
- Check **System**, **Light**, and **Dark** in the calculator and on the timer card.

Run the deadline, fold and step tests from the `android` directory with JDK 21.

```sh
src=src/com/juringari/bake
javac -d build/tests "$src/TimerPlan.java" "$src/RingStep.java" test/*.java
java -ea -cp build/tests com.juringari.bake.TimerPlanTest
java -ea -cp build/tests com.juringari.bake.RingStepTest
```

## Google Play bundle

Set BUNDLETOOL_JAR to the absolute path of Google's bundletool-all JAR (tested with 1.18.3) and BAKE_ALIAS to the signing key alias. With the build environment above, run `bash android/build.sh --bundle`. This builds the APK and a signed, validated `android/build/Bake.aab`. Keep the keystore and its password outside the repository and maintain a secure backup.

Before the first internal release, configure Play App Signing with the existing app signing key if Play should update sideloaded installs of the same package. Follow the encrypted key export instructions in Play Console. The bundle signature alone does not determine the certificate on Play-delivered APKs. Compare the app signing certificate SHA-256 with the installed APK before testing an update.

Use https://bake.juringari.com/privacy/ for the privacy policy. The same document ships offline in Settings. On a test phone, save a recipe in a previous APK of the same package, update via internal testing, check the recipe, start a timer, lock the phone and verify notification, ringing, snooze and stop. Repeat after a reboot.
