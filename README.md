# Typing Practice

A step-by-step touch-typing course — live at https://balakram.github.io/practicemode/
Companion to the [Typing Test](https://balakram.github.io/typing/) site.

## Features
- **18 lessons**: home row → every letter → capitals & punctuation → number row → numeric keypad.
- **5 exercises per lesson**: new keys, key mix, words, text, and a lesson test with speed targets.
- **Live finger guide**: colour-coded keyboard, highlighted next key, Shift hints and an on-screen pair of hands showing which finger to use.
- **Stars & progress**: up to 3 stars per exercise, "continue where you left off", course progress meter.
- **Free practice** with random words (optional capitals / punctuation / numbers) or any text you paste.
- **Progress page**: speed & accuracy chart, problem-key heat-map, session history, backup export/import.
- **10-finger guide** covering home position, finger zones, Shift, posture and practice habits.
- Shares theme and key statistics with the Typing Test site, so its weak-key drill knows what you miss here.

## Layout
```
index.html        single-page app
css/app.css       shared styles (same as the typing-test site)
css/practice.css  course-specific styles
js/course.js      curriculum, finger map, exercise generators
js/tutor.js       letter-by-letter runner, keyboard and hands
js/app.js         routing, lessons, free practice, progress
js/ui.js          shared helpers and charts
data/words.json   word list
```
Run locally with `python3 -m http.server` (ES modules need a web server).
