# Setting up Google for Study Quiz

These are the steps only the owner can do: a Google Cloud project, Google sign-in for the family's
accounts, the Drive API and a Gemini key. They take about half an hour, all in the browser, and
cost nothing: the project never gets a billing account, so nothing in it can ever be charged.

Each child's topics, material, questions and progress live in that child's own Google Drive, and
the app may only see the files it made there (the `drive.file` permission; decision D-20 in
[the plan](plan/study-quiz-v1.md)). Afterwards, the [Drive spike](#run-the-drive-spike) checks
with a real child's account that this works, that the child's account may sign in, and whether
Google asks to sign in again after a week.

You need:

- the parent's Google account: it owns the Google Cloud project and the Gemini key, nothing else;
- a child's Google account for the spike (a real one: see
  [Children's accounts](#childrens-accounts));
- a desktop browser (Chrome, Edge or Firefox) and Python 3 to serve the spike page.

## 1. A Google Cloud project without billing

1. Open <https://console.cloud.google.com/> signed in as the parent. Accept the terms if asked.
2. If Google offers a free trial ("Start free", "Activate"), **decline** it: the trial asks for a
   credit card and creates a billing account. None of what follows needs one.
3. In the project picker at the top, choose **New project**: name `Study Quiz`, location
   "No organization". If the form shows a **Billing account** field, you already have one (see
   below); create the project anyway and unlink it in the next step. Make sure `Study Quiz` is the
   selected project.
4. Check: **Billing** (in the menu ☰) should say *"This project has no billing account"*. Leave it
   that way. If a later step ever asks you to enable billing, stop: that step is not meant to be
   done, and the plan says such a change is the owner's decision.

### If a billing account exists already (an earlier free trial, say)

A billing account on its own costs nothing: only projects linked to it can cause charges. What
matters is that `Study Quiz` is not linked to any billing account. A free-trial account that was
never upgraded ("Activate full account") cannot charge the card at all: when the trial ends, its
projects stop. An upgraded one can.

1. **Unlink Study Quiz** (always enough for this app): with `Study Quiz` selected, ☰ →
   **Billing**. If it shows a linked billing account, open **Account management**, find
   `Study Quiz` in the list of projects, and in its **⋮** menu choose **Disable billing**
   (sometimes *Change billing* → no billing account). Confirm. Back on ☰ → **Billing**, the
   project should now say *"This project has no billing account"*.
2. **Close the old billing account** (optional, if you want no billing account at all): ☰ →
   **Billing** → **Manage billing accounts** (or <https://console.cloud.google.com/billing>),
   open the account, **Account management** → **Close billing account**. Closing unlinks every
   project still linked to it; projects that need billing (none of Study Quiz's) stop working.
   Charges already incurred are still billed. Before closing, the list of linked projects shows
   whether anything else of yours still uses it.
3. **Check the Gemini key** after step 5 below: in AI Studio, the key's project must show the
   **Free** plan. A key in a project linked to billing is on the paid tier, where every request
   is charged.

You need the *Billing Account Administrator* or *Project Billing Manager* role for this; as the
account's creator you have it.

## 2. Enable the Drive API

☰ → **APIs & Services** → **Library**, search for **Google Drive API**, open it, **Enable**.

## 3. The OAuth consent screen, in Testing mode

This is what Google shows when someone signs in to Study Quiz. It stays in **Testing** mode for
good: free, no review by Google, and only the accounts you list can sign in.

1. Open <https://console.cloud.google.com/auth/overview> with `Study Quiz` selected (in the
   menu: ☰ → **APIs & Services** → **OAuth consent screen**, which newer consoles call
   **Google Auth Platform**). Click **Get started** if asked. This is a settings page, not an API:
   nothing in the API Library needs enabling for it (an entry like "Google OAuth Service API"
   there is something else; leave it alone).
2. **App information:** app name `Study Quiz`; user support email: the parent's address.
3. **Audience:** **External**.
4. **Contact information:** the parent's address. Agree to the user data policy, **Create**.
5. Under **Audience**, check that the publishing status is **Testing**. Do **not** click
   *Publish app* (that is a decision for later, see below). Under **Test users**, **Add users**:
   every child's Google account (Testing mode allows up to 100). Only these accounts can sign in.
6. Under **Data access**, **Add or remove scopes**, filter by "drive.file" and add
   `.../auth/drive.file` ("See, edit, create, and delete only the specific Google Drive files you
   use with this app"). **Update**, then **Save**. Do not add the plain `.../auth/drive` scope:
   the app must never see a whole Drive.

What the child sees when signing in, in Testing mode:

- Google may first show **"Google hasn't verified this app"**. Click **Continue** (on some screens
  **Advanced** → **Go to Study Quiz (unsafe)**), then allow the access. This is expected for an
  app in Testing mode.
- Google may ask the child to sign in and approve again after about seven days (it issues
  short-lived grants to apps in Testing mode). The spike's step 4 checks whether that happens; if
  it does, publishing the app may avoid it, and that is a decision for you.

## 4. The web OAuth client ID

1. ☰ → **APIs & Services** → **Credentials** (or *Google Auth Platform* → **Clients**) →
   **Create credentials** → **OAuth client ID**.
2. Application type: **Web application**, name `Study Quiz web`.
3. **Authorized JavaScript origins**, add both:
   - `http://localhost:5173` (development and the spike);
   - the GitHub Pages address **without a path**: `https://lsiroki.github.io`. The app itself
     lives at `https://lsiroki.github.io/study-quiz/`, but an origin is only scheme and host. If
     the client exists already, add this origin to it: ☰ → **APIs & Services** → **Credentials**
     → `Study Quiz web` → **Authorized JavaScript origins** → **Add URI** → **Save**.
4. **Authorized redirect URIs:** leave empty (the app uses Google's popup, not redirects).
5. **Create**, and copy the **client ID** (`…apps.googleusercontent.com`). It is not a secret:
   it identifies the app and goes into the app's build configuration: the repository's Actions
   variable `GOOGLE_CLIENT_ID` on GitHub (see "Deploy" in `README.md`), and `VITE_GOOGLE_CLIENT_ID`
   for a local build (decision D-10). There is no client
   secret to keep; the app does not use one.

New origins can take a few minutes, sometimes longer, to take effect.

## 5. A Gemini key from Google AI Studio

1. Open <https://aistudio.google.com/> signed in as the parent and accept the terms.
2. **Get API key** → **Create API key**. When asked for a project, choose `Study Quiz` (if it is not
   in the list, use **Import project** and pick it). This puts the key in the same billing-free
   project, so it stays on the free tier.
3. Check that the key's plan shows **Free** (*"Free of charge"* / no billing). Do not click
   *Set up billing*.
4. Copy the key (`AIza…`) and keep it somewhere private for now. It never goes into the
   repository (decision D-3 in the plan).

The same key serves every child: the parent enters it once in the parent area on each child's
device, and the app keeps it in that child's Drive folder.

In the app: on the child's home screen, **Elternbereich** at the bottom → the PIN → **Einstellungen**
→ paste the key → **Speichern**.

Free tier: roughly ten requests a minute and a few hundred a day for a Flash model, shared by all
children using the key. Google may use free-tier inputs to improve its products; the app only
sends school material.

## Start the app with a child's account

Once steps 1–5 are done, the app runs with Google: locally with the client ID in `.env.local`
(see "Develop" in `README.md`), on GitHub Pages with the Actions variable `GOOGLE_CLIENT_ID`.
Locally it must be opened as exactly **<http://localhost:5173/>**, the origin from step 4.

1. **Mit Google anmelden**, choose the child's account and allow the access to Google Drive
   (leave its tick set: without it the app cannot save and says so). For a Family Link account,
   approve Study Quiz on the parent's phone the first time.
2. The app creates `Study Quiz/` in the child's My Drive. The screen says no child exists yet:
   open **Elternbereich**, choose the PIN, and create the child's profile (name and picture).
3. **Einstellungen** → paste the Gemini key (step 5).
4. Make the first topic: **Neues Thema** on the child's home screen, or under **Elternbereich** →
   **Themen**. Give it a name, take photos of the pages (**Foto machen**) or pick photos or PDFs
   (**Fotos oder PDF wählen**), then **Fragen erzeugen**. After about a minute the topic has about
   30 questions and is **Heute** on the home screen.

On the child's next device, sign in with the same account: the app finds `Study Quiz/` by name
and shows the same profile and progress.

Everyday behaviour:

- Google's sign-in lasts an hour in a browser app. Within it, nothing is asked again; after it the
  app shows **Weiter als …** on its next start (one tap, no account choice). If it runs out while
  the app is open, a banner **Nicht mit Google verbunden – Verbinden** appears; answers given
  meanwhile are kept on the device and saved once the child taps **Verbinden**.
- Offline the app keeps working from what it has on the device; answers are saved to Drive once
  it is online again. If the child used another device meanwhile, the later change to the same
  file wins.
- **Uploads** need the device online and the Gemini key. If Gemini's free quota is used up (or
  the network drops) while the questions are made, the photos are kept in Drive and the topic
  shows **Hier fehlen noch Fragen – Fragen jetzt erzeugen**: tap it later, on the child's home
  screen or under **Elternbereich** → **Themen**. **Material hinzufügen** adds pages to a topic;
  its new questions are added to the old ones and the topic becomes **Heute**.
- **New questions by themselves:** once the child has spent a week on a topic and fewer than about
  15 of its questions are left to master, the app makes about 30 new ones from the topic's saved
  material, in the background on the child's device, without repeating the old ones. They come in
  over the next two days. **Elternbereich** → **Themen** → **Neue Fragen erzeugen** does it at once
  for any topic. If Gemini's free quota is used up, the app says nothing to the child and tries
  again two hours later; **Themen** shows until when it waits.
- **Checking the questions:** **Elternbereich** → **Themen** → **Fragen ansehen** lists a topic's
  questions with their correct answers and how the child answered each (**Mit Fehlern**, **Immer
  richtig**, **Noch nicht gefragt**). A question that is wrong or unclear can be marked **Als
  fehlerhaft markieren**: it is no longer asked, and new questions from Gemini are told not to
  repeat it (**Markierung aufheben** takes it back). **Löschen** removes a question for good.
- **Abmelden** is under **Elternbereich** → **Einstellungen** → **Google-Konto**: it removes the
  app's data from this device (it stays in Drive), for example to hand the device to another
  child.

## The parent area and its PIN

The parent area (**Elternbereich**, at the bottom of the child's home screen) asks for a 4-digit PIN
the first time it is opened, on each child's account; the app keeps only a hash of it in
`Study Quiz/app.json` in the child's Drive. It keeps curious children out, nothing more. Forgot the
PIN? In a browser signed in to the child's Google Drive, download `Study Quiz/app.json`, remove its
`"pin": { … }` part in a text editor (keep the rest: the child's id in it ties the child to their
progress), and upload it back over the old one (right-click the file → **File information** →
**Manage versions** → **Upload new version**). The next time the parent area opens, it asks for a
new PIN. Change it in the parent area under **Einstellungen** → **PIN ändern**.

## Children's accounts

Children under the age for an own Google account in your country (16 in Germany, 13 in many
others) have accounts supervised with **Family Link**. Supervised accounts have their own rules for
signing in to other apps with Google: the parent may have to allow "Sign in with Google" for the
child, or approve Study Quiz, in the Family Link app; some permissions may be blocked for them.
That is why the spike signs in with a real child's account. If Google refuses the child's
sign-in, note the exact message: it is a result too.

Tried on 2026-12-27 (decision D-24 in the plan): a child's account supervised with Family Link
signs in and gets the `drive.file` permission once the parent has approved Study Quiz in Family
Link. Expect that approval request on the parent's phone at each child's first sign-in; after
it, the child signs in as usual.

## Run the Drive spike

The spike is one page in `spike/`, outside the app. Signed in with a child's account and the
`drive.file` permission, it creates a test folder with files in that child's Drive the way the app
will lay them out (`app.json`, a topic folder, `questions.json`, `progress.json`), lists, reads and
changes them, and finds the folder again by its name, as the app will on the child's next device.
A week later it asks Google for a new token without a prompt.

### Start it

From the repository:

```bash
python3 -m http.server 5173 --bind 127.0.0.1 --directory spike
```

Open **<http://localhost:5173/>** (exactly this address: `127.0.0.1` would not match the origin
registered in step 4). Stop the server with Ctrl+C. The app's own dev server also starts on port
5173 when it is free: stop it first, or the spike's server cannot take the port.

`http://localhost:5173/?demo` runs the same page against a simulated Google, without any account;
it is for trying the page out, its results mean nothing.

The page remembers the results and the first sign-in in this browser, so use the same browser for
the week check. If the child's account is not in this browser yet, Google's popup offers *Use
another account*.

### Run it

1. Under **Settings**, paste the client ID.
2. **1 Sign in:** **Sign in with Google**, choose the child's account and allow the access. If
   Family Link asks for a parent's approval, give it on the parent's phone and try again. A
   refusal shows as ✗ with Google's message.
3. **2 Files in the child's Drive:** **Run the file tests**. Each test shows ✓ or ✗ in *Results*.
   The folder `Study Quiz Spike …` now appears in the child's Drive.
4. **3 As a new device:** **Find the test folder by name**. To try it on a real second device,
   open the page in another browser on this computer, paste the client ID, sign in with the same
   account and click this button there.
5. Click **Copy results as text** and paste the text on the Study Quiz card.

### A week later

Step 4 checks whether Testing mode makes the child sign in again after about a week. On or after
the seventh day after the first sign-in, start the server again, open <http://localhost:5173/>
**in the same browser**, and under **4 A week later** click **Get a new token without a prompt**.
Then answer the page's question: did Google show a sign-in or consent screen, or did the token
come silently? Copy the results again and paste them on the card.

Do not use **Revoke this account's grant** before the week check: it starts the week over.

### Clean up

When the spike is done, delete the `Study Quiz Spike …` folders from the child's Drive. The
app's access can be removed at <https://myaccount.google.com/permissions> (*Study Quiz*), but the
app will ask for it again on the first real sign-in anyway.

### When something goes wrong

| What you see | What to do |
| --- | --- |
| `Error 400: origin_mismatch` | Open the page as `http://localhost:5173` (not `127.0.0.1`), check the origin in step 4, wait a few minutes. |
| `Error 403: access_denied`, "has not completed the Google verification process" | The account is not a test user: add it in step 3.5. |
| A ✗ with `HTTP 403 … Google Drive API has not been used in project …` | Enable the Drive API (step 2) and wait a minute. |
| The popup does not open | Allow popups for `localhost:5173` in the browser. |
| `sign-in popup_closed` | The popup was closed before access was allowed; sign in again. |
| Family Link blocks the sign-in | Note the message, then look in the Family Link app, in the child's settings, for the one about signing in to apps and sites with Google, and try again. |
