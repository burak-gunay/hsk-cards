# Official HSK 3.0 word list

`syllabus.json` holds all 11,000 words for HSK 1 to 9, extracted from the official
《HSK考试大纲》 PDF that chinesetest.cn links to as "Test Syllabus":
https://hsk.cn-bj.ufileos.com/3.0/新版HSK考试大纲1219.pdf (vocabulary section, from page 77).

Each row is `[number, level, word, pinyin, part of speech]`, copied as printed:

- `1（4）` means the word belongs to HSK 1, and its bracketed part of speech is only tested at HSK 4.
- A digit after a word (`会1`) is how the syllabus tells apart words written the same way.

Row 896 (像) wraps onto two lines in the PDF and was joined by hand.
The syllabus has no English. Meanings and examples live in `../content`.
