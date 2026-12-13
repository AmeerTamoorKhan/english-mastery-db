# English Mastery 🦉

A cumulative (spiral) English course for kids, Grades 1–12, with student accounts, progress tracking and a teacher dashboard.
Runs entirely on **Cloudflare Workers + D1** (free tier is enough for a class).

## What's inside

| Part | Where |
|---|---|
| API (login, progress, flashcards, writing, teacher) | `src/worker.js` |
| Database schema | `migrations/0001_init.sql` |
| Website (no build step, plain ES modules) | `public/` |
| Lessons | `public/js/content/lessons-g1.js`, `-g2.js`, `-g3.js` |
| Verbs V1–V5, idioms, expressions, 62-module map | `public/js/content/library.js` |

**14 full lessons** (Grade 1–3: parts of speech → nouns → pronouns → verbs → am/is/are → adjectives → articles → plurals → adverbs → prepositions → present simple → past simple → past continuous → conjunctions). Each lesson has 12 steps covering all 16 components of the plan: warm-up revision, learn (colour-coded grammar), vocabulary, flashcards, dialogue + role-play, expressions, story, guided practice, game, listening, speaking, writing, cumulative quiz and personalised feedback.

**10 learning worlds:** English Academy, Conversation World, Story Land, Flashcard Factory (spaced repetition), English Playground (8 games incl. 60-second Grammar Battle), Speaking Studio (speech recognition), Word Library (88 verbs × 5 forms, idioms, phrasal verbs), Writing Workshop (teacher feedback), Quiz Arena, Smart Revision.

**Spiral learning:** warm-ups and quizzes always mix ~40% new / 30% recent / 30% older material, biased toward each student's weakest skills. Every wrong answer is saved with the skill behind it and comes back in Smart Revision until answered correctly. A skill is "mastered" only after repeated success.

## Deploy (GitHub → Cloudflare)

The D1 database `english-mastery-db` already exists on your Cloudflare account with the schema applied, and its id is in `wrangler.toml`.

1. Push this folder to a new GitHub repository.
2. Cloudflare dashboard → **Workers & Pages → Create → Import a repository** → pick the repo.
   - Build command: *(leave empty)* · Deploy command: `npx wrangler deploy`
3. After the first deploy, open the Worker → **Settings → Variables and Secrets** and add:
   - `TEACHER_CODE` (Secret) – the code you type to create a teacher account. **Required for teacher sign-up.**
   - `CLASS_CODE` (Secret, optional) – if set, students need it to sign up (stops strangers joining).
4. Visit the site, click **Create an account → "I am a teacher"**, enter your `TEACHER_CODE`. You land on the Teacher Dashboard.
5. Share `https://<your-site>/#/signup` with students.

Every push to the main branch redeploys automatically.

CLI alternative: `npm install`, `npx wrangler login`, `npx wrangler secret put TEACHER_CODE`, `npm run deploy`.

## Run locally

```bash
npm install
npm run db:local          # create/upgrade local database
echo "TEACHER_CODE=teach123" > .dev.vars
npm run dev               # http://localhost:8787
```

## Teacher dashboard

- Class table: lessons done, average quiz score, stars, XP, streak, 7-day accuracy, open mistakes, new writing, last active (sortable, searchable, CSV export)
- Class skills chart, weakest first – for whole-class revision planning
- Per student: knowledge profile, 14-day activity, lesson stars/scores, every open mistake with the student's answer, recent activity, all writing with a feedback box (students see your feedback), reset password, delete account

## Parent messages (SMS / WhatsApp)

Students can add a parent's phone number when they sign up (optional), or you can add it on the student's page. Swedish numbers in any format (`070-123 45 67`, `0701234567`, `+46 70…`) are stored as `+4670…`; other countries must start with `+`.

On each student's page, **Message parent** builds a short progress report in **Swedish or English** (questions this week, % correct, lessons completed, streak, strong skills, skills to practise). You can edit the text before sending, and every message is logged on the student's page.

| Way to send | Cost | Setup |
|---|---|---|
| 💬 WhatsApp | free | none – opens WhatsApp with the message filled in |
| 📱 SMS from my phone | your normal plan | none – opens your phone's SMS app |
| 📨 Send SMS now / Text all parents / weekly | ~0.35–0.50 kr per SMS | 46elks account (below) |

**Automatic SMS with 46elks (Swedish provider):**
1. Create an account at 46elks.se and add credit. Copy the API username and API password from the dashboard.
2. In Cloudflare → Worker → Settings → Variables and Secrets add secrets `ELKS_USERNAME` and `ELKS_PASSWORD`.
3. Optional: variable `SMS_FROM` = sender name (max 11 letters/digits, default `EngMastery`).
4. Optional weekly report: variable `WEEKLY_SMS` = `sv` or `en`. Every Friday 17:00 (Swedish winter time) each parent gets an automatic report.

Privacy: only store a parent's number with their consent, and remove it (clear the field → Save number) if they ask (GDPR).

## Adding lessons

Add an object to a `lessons-gN.js` file (copy an existing one). Mark words with `word_tag` (`n`, `pn`, `v`, `hv`, `adj`, `adv`, `prep`, `art`, `conj`; use `~` for multi-word, e.g. `next~to_prep`) and the site automatically colours them, makes Word Hunter questions, and mixes them into every later warm-up, quiz and revision. Create `lessons-g4.js` and import it in `public/js/bank.js`.

## Security

Passwords are hashed with PBKDF2-SHA256 (100k iterations, per-user salt); sessions are random 256-bit tokens in HttpOnly SameSite cookies; repeated wrong logins lock the account for 10 minutes; only teachers can read other users' data. Only name, username, password and (optionally) a parent's phone number are collected.

## Database upgrades

New tables/columns live in `migrations/`. The live database is already up to date; for future migrations run `npm run db:remote`.
