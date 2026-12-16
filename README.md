# HSK Cards

Flashcards for the official HSK 3.0 word list, for iPhone and web. No accounts, no tracking, works offline.

## Use it on this Mac

    npm start        # then open http://localhost:4173

There is nothing to install first; it only needs Node. Run `npm test` to check everything.

## Use it on an iPhone

Open https://burak-gunay.github.io/hsk-cards/ in Safari, then Share > Add to Home Screen.
GitHub Pages only delivers the app and its updates; pushing to `main` publishes a new version. Progress stays on the phone.

Each device keeps its own progress. To catch a second device up, tick the words you know in Words, or use Settings > Save backup and Load backup.

## Add a level

All 11,000 official words are already in `official/syllabus.json`. They only need English and examples.

1. Create `content/hsk4.txt` with one line per word, in the same format as `content/hsk3.txt`:
   `word | English | example sentence | translation`
2. Run `npm run build`. It adds the official pinyin, works out pinyin for the sentences, lists any words still missing, and refuses words that aren't in that level.
3. Run `npm test`, then push to `main`. The level appears under Settings > Levels.

Where a character has a less common reading, spell it out after it: `我明天还{huán}书。`

Example sentences can be left blank. If a sentence uses a name or word the syllabus lacks, the build says so; add it to `EXTRA` in `tools/pinyin.mjs`.

After changing anything in `app`, run `npm run build` so phones notice the update.

## Layout

| Folder | What it holds |
| --- | --- |
| `app` | The finished app. This is the only folder to publish. |
| `content` | English meanings and example sentences, one file per level |
| `official` | The official word list and where it came from |
| `tools` | Build script and local server |
| `test` | Automated checks |
