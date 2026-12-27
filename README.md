# Bake · Bread and pizza

[Open Bake](https://bake.juringari.com/) · [See how it works](https://juringari.com/bake/) · [Build for Android](android/README.md)

Bake is a dough calculator and baking guide for the web and Android. Work out how much water to add to a loaf, scale a pizza recipe for six people, or follow a batch from the first weigh-in to the oven.

<img src="docs/bake-bread-light.png" alt="Sunday loaf with 500 g of flour, 70% hydration and 10% starter" width="24%"> <img src="docs/bake-guide.png" alt="Guided bake showing how to fold the dough during the first rise" width="24%"> <img src="docs/bake-timer-dark.png" alt="Separate timers for the first rise and the next set of folds" width="24%"> <img src="docs/bake-pizza-dark.png" alt="Six 300 g pizza dough balls for tomorrow" width="24%">

## Start with the dough

For **bread**, tap a flour preset for one, two or three loaves, or enter any flour weight. Use − and + under Split into to divide the same dough into up to 48 loaves without changing the ingredients. After the first rise, the guide shows how much dough to weigh for each loaf. For **pizza**, choose the number of dough balls and whether you plan to bake today or tomorrow. Tap the weight beside the dough ball count to change this batch. Settings → Portions lets you change the defaults for the flour per loaf (400 g) and dough per pizza (300 g). Both work with sourdough starter or instant yeast. Drag the scales, tap a preset or type a value to update the ingredient weights.

For example, six sourdough pizzas for tomorrow at 64% hydration need **976 g flour, 586 g water, 217 g starter and 22 g salt**. Bake accounts for the flour and water in the starter. The displayed weights are rounded individually.

## Follow a bake

Select **View recipe** beside the ingredients to read the method. Choose **Start guided bake** to work through one step at a time. Starting a bake saves its recipe automatically. Check off ingredients as you weigh them. Short videos show how to fold dough, test a loaf with a fingertip and stretch a pizza.

- **Adjust the timing.** Set the room temperature for an estimate of how long the dough will take to rise. The default is 22 °C. Pick a serving time for an approximate start time. The guide estimates the finish from your current step and timer. It flags targets you can no longer reach.
- **Run timers together.** Tap a duration to start it, or use **Edit** for a different length or fold count. Start a four-hour rest and a 30-minute fold reminder for the same loaf. Confirm a fold when you finish it. The next interval starts then, while the rest timer keeps running.
- **Switch batches.** Check tomorrow’s pizza quantities without losing your place in today’s loaf. Each batch in **Baking** has its own start time, progress and timers. Choose **Resume baking** to return to the original ingredients and step. Swipe the entry sideways and confirm to discard progress. Active timers keep running.

When you finish with timers still running, choose whether to stop or keep them. The choice only affects this batch. Finished bakes appear in your local history with notes and time spent on each step. Bake measures wall time between step changes, including time away from the app. Unfinished recipe checklists stay in the current tab.

Use **Preview** to read the next step without advancing. If the current step has a timer, **Next** opens that same preview. Ending the timer advances the guide. You can undo for up to ten seconds while time remains. Fold reminders run independently.

For a future meal, the guide shows when to begin. Find the plan in **Baking** until you start the first step. For several pizzas, open **Plan oven batches** in the schedule and enter how many fit at once and the minutes between batches. The meal time is for the first pizza. Bake also estimates when the last one will be ready. During final proof it shows when to preheat. **Add to calendar** opens an event draft on Android or downloads a calendar file in a browser. Save or import the event and check its alert in your calendar. Recreate it if the schedule changes. The pizza estimate is for the first pizza in a home oven.

## Keep a recipe or send it to someone

Open **Recipes**, give the dough a name and choose **Save**. After changing a saved name or room temperature, choose **Update recipe** or **Save as copy**. Use **Share draft** in the preview to share changes before saving them. **Share saved recipe** sends the original. Share a link or QR code to send the recipe to another device. The recipient can preview the ingredients before loading or saving the recipe. Links include the recipe name, quantities and room temperature. Notes, timers and bake history stay on your device.

Bake works without an account. Recipes, preferences and progress are stored locally. The browser, Android app and embedded dashboards can have separate storage. Use a recipe link to move a favourite between them.

## Choose where to bake

**Web** · [Open Bake](https://bake.juringari.com/) once while online. You can then use it offline in a supported browser or [install it on your home screen](https://juringari.com/bake/#install). Keep the page open for browser reminders. For a wake-up alarm, use your phone’s clock or the Android app.

**Android** · The [Android app](android/README.md) includes the calculator, guide and videos offline. Timers ring in the background without opening a screen. Tap the notification to see the step in **Baking**. Ringing lasts two minutes by default. Change it in **Settings → Alarm duration**. **Silence** keeps the instructions open. To hear the reminder again, choose 5, 10 or 15 minutes. Check **Settings → Alarms & test** before relying on alerts.

**Settings** · Choose grams or ounces, Celsius or Fahrenheit, a light or dark theme, and separate controls for slider sounds and vibration. Bake speaks English, Slovenian, German, Spanish, French, Italian and Portuguese.

## Add Bake to Home Assistant

On a kitchen tablet, you can give Bake its own entry in the Home Assistant sidebar. Home Assistant displays the hosted app directly.

1. Open **Settings → Dashboards → Add dashboard**.
2. Choose **Webpage** and enter `https://bake.juringari.com/` as the webpage URL.
3. Set the title to **Bake** and optionally choose the `mdi:bread-slice` icon.
4. Leave **Add to sidebar** enabled and select **Create**. Open **Bake** from the sidebar.

For Slovenian, use `https://bake.juringari.com/?lang=sl`. A language you have already chosen in Bake takes priority.

<details>
<summary>Put Bake on an existing dashboard instead</summary>

Edit the dashboard, add a **Webpage** card and enter the same URL. If you prefer the YAML editor, paste this card and adjust the height to fit your screen.

```yaml
type: iframe
url: https://bake.juringari.com/
aspect_ratio: 170%
```

</details>

The tablet needs access to the site. Bake timers run on the device displaying the page. Home Assistant does not create timer entities or automations for them.

[Home Assistant dashboard guide](https://www.home-assistant.io/dashboards/dashboards/#webpage-dashboard) · [Webpage card documentation](https://www.home-assistant.io/dashboards/iframe/)

## Run it locally

From the repository root, run `python3 -m http.server 8000 --directory site/public` and open [localhost:8000](http://localhost:8000/).

The [web app](site/README.md) and [Android app](android/README.md) share the calculator, recipes, translations and videos in [site/public](site/public/). Android adds its own alarm scheduler and notifications.

Made by [Davor Val Vega](https://juringari.com/).
