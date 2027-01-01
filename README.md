# Garden Helper

Garden Helper is a small website for a home gardener in Terre Haute, Indiana. It says what to do in the garden each week, where plants will do well, and how to get the soil ready. It can also send a weekly email, warn about frost by email, and add garden jobs to a phone calendar.

Setting it up takes three steps: turn on the website, set up the emails, and add the app to the iPhone. Each step is done on a web page or a phone, with nothing to install.

## 1. Turn on the website

1. Open this repository on GitHub and choose **Settings** in the top menu.
2. In the left menu, choose **Pages**.
3. Under **Build and deployment**, set **Source** to **GitHub Actions**.
4. Choose **Actions** in the top menu. If GitHub asks whether to enable workflows, agree.
5. In the left list, choose **Publish website**, then **Run workflow**, then the green **Run workflow** button.
6. After a minute or two, a green check mark appears next to the run.

The website is now at:

```
https://YOUR-GITHUB-NAME.github.io/REPOSITORY-NAME/
```

The exact link is also shown under **Settings → Pages**. The site updates itself whenever something changes on the `main` branch.

## 2. Set up the emails

The emails are sent from a Gmail account that you choose. It can be your own, or one you make just for this.

### Get an app password from Google

An app password is a separate password for one program. It lets Garden Helper send mail without knowing your normal password, and you can cancel it at any time.

1. Go to [myaccount.google.com](https://myaccount.google.com) and sign in to the sending account.
2. Choose **Security**, then **2-Step Verification**, and turn it on if it is off.
3. Go to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
4. Type a name such as `Garden Helper` and choose **Create**.
5. Copy the 16-letter password. Google shows it only once.

If Google says app passwords are not available, check that 2-step verification is on. Some work and school accounts do not allow them, so use a personal account.

### Add the details to GitHub

1. In this repository, choose **Settings**.
2. In the left menu, choose **Secrets and variables**, then **Actions**.
3. On the **Secrets** tab, choose **New repository secret**.
4. Add each of these, one at a time:

| Name | Secret |
| --- | --- |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | The sending Gmail address, such as `you@example.com` |
| `SMTP_PASS` | The 16-letter app password |
| `MAIL_TO` | The address that should get the emails. For more than one, put a comma between them. |

5. Switch to the **Variables** tab and choose **New repository variable**. Name it `APP_URL` and paste in the website link from step 1. The button in each email opens this link.

Always add the addresses and the password as secrets, not variables. Variables can be seen by more people.

### Send a test email

1. Choose **Actions** in the top menu.
2. In the left list, choose **Weekly garden email**.
3. Choose **Run workflow**. Leave **Preview only, do not send** unticked, then press the green **Run workflow** button.
4. The email should arrive within a few minutes. Look in the spam folder the first time, and mark it as not spam.

To read the email without sending it, tick **Preview only, do not send**. The text then appears on the page for that run.

### When emails are sent

- **Weekly garden email:** Sunday morning, a little after 7 am in summer and 6 am in winter.
- **Frost alert:** in the afternoon, only when tonight or tomorrow night may reach 36°F or lower. It is active from mid April to early November.

GitHub sometimes starts scheduled jobs late, so the times can slip by an hour or so.

## 3. Set up the iPhone

### Add the app to the home screen

1. Open the website link in **Safari**.
2. Tap the **Share** button (a square with an arrow pointing up). If you do not see it, tap the **three dots** first.
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Open Garden Helper from its new icon before adding any plants.

The home screen app and Safari keep separate lists. Always use the icon, so everything stays in one place.

### Add the garden calendar

1. Open the iPhone **Calendar** app and tap **Calendars**.
2. Tap **Add Calendar**, then **Add Subscription Calendar**.
3. Enter the website link with `calendar/garden.ics` added to the end:

```
https://YOUR-GITHUB-NAME.github.io/REPOSITORY-NAME/calendar/garden.ics
```

4. Tap **Subscribe**, then **Done** or **Add**.

For Google Calendar, use a computer: next to **Other calendars**, choose **+**, then **From URL**, and paste the same link.

This calendar holds general garden jobs for the area and updates by itself. To remove it, delete the subscription from the same **Calendars** list.

## What is private

- The plant list, yard map, journal and photos stay on the phone. They are never sent to GitHub or anywhere else. This also means the emails and the subscribed calendar show general jobs, not jobs for the plants on that list.
- Everything she adds is saved on her own device the moment she changes it. The **Saved** mark at the top of every screen shows this, and tapping it says when the garden was last saved and backed up.
- Because nothing is stored online, a lost phone means a lost garden record. **Settings → Back up or move your garden** makes a backup file she can keep in iCloud Drive or email to herself. The same file opens her garden on a computer or a new phone. The app shows a small dot on the Saved mark when a backup is due.
- This repository and the website are public. They name the city and ZIP code, and hold no personal details.
- The email addresses and the app password are kept in GitHub's encrypted secrets. Nobody can read them there, not even you, but you can replace them.
- The records of each run on the **Actions** tab are public too. They show the subject of an email, never who it went to.

## If something goes wrong

**The emails stopped.** GitHub can switch off scheduled jobs in a public repository after 60 days without changes. Each job asks GitHub to keep it on every time it runs, but GitHub does not promise that this always works. Choose **Actions**, pick **Weekly garden email** in the left list, and press **Enable workflow** if you see that button. Do the same for **Frost alert** and **Publish website**.

**An email did not arrive.** Choose **Actions** and open the latest run. A red cross means it failed: open the run and read the line marked as an error. It says which setting is missing or whether Google refused the sign-in. If it did, create a new app password and replace `SMTP_PASS`.

**There was no frost alert.** An alert is sent only when the forecast low is 36°F or less. Low spots can be colder than the forecast. If the weather service is down in the afternoon, there is no check until the next day.

**The frost dates seem wrong.** To change them for the app, use its **Settings** on the phone. To change them for the emails and the calendar, open `js/location.js` on GitHub, press the pencil, change `lastFrost` and `firstFrost`, and choose **Commit changes**. Dates are written as month and day, such as `04-18`.

**The weather is missing.** The forecast comes from the National Weather Service, which is sometimes unavailable. It usually returns by itself within a few hours.

**The website link shows "404".** Check that **Settings → Pages → Source** says **GitHub Actions**, then run **Publish website** again.

## For developers

- Plain HTML, CSS and ES modules, with no build step. Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- Run the site: `python3 -m http.server 8080`
- Run the tests (Node 20 or newer): `npm test`
- Preview an email without sending it:

```
npm ci --prefix scripts
node scripts/weekly-email.mjs --dry-run --date 2027-04-18 --forecast tests/fixtures/forecast-frost.json
node scripts/frost-alert.mjs --dry-run --date 2027-04-18 --forecast tests/fixtures/forecast-frost.json
```

Previews are written to `scripts/preview/`, or to another folder with `--out`. `--forecast` reads a saved weather response and can be left out.

- Build the calendar feed: `node scripts/build-calendar.mjs`
- Set `SKIP_EMPTY=1` to skip the weekly email when there are no jobs.
