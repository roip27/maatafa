# מעטפה
אפליקציה שממליצה כמה לשים במעטפה, לפי ממוצע של ארבעה מחשבוני מתנות.

- `gift-data.js`: הנתונים של האתרים. מתעדכן פעם בחודש. אחרי שינוי יש לעדכן גם את `?v=` ב-`index.html`.
- `gift-engine.js`: החישוב.
- `gift-firebase.js`, `gift-cloud.js`: כניסה עם Google ושמירת היומן.
- `assets/app.js`: האפליקציה הבנויה.

## מספר גרסה
בכל עדכון משנים את `window.APP_VERSION` ב-`index.html` (מופיע בעמוד "אני") ואת `?v=` של כל הקבצים. שיפור או תוספת: 1.1 → 1.2. תיקון קטן או עדכון סכומים חודשי: 1.1 → 1.1.1.

## קריאת הזמנות
`gift-scan.js` מקטין את התמונה ושולח אותה ל-Worker בשם `maatafa-scan` ב-Cloudflare (`worker/index.js`). חיבורים: `AI` (Workers AI) ו-`USE` (KV בשם maatafa-usage, סופר שימוש יומי). שינוי בקובץ כאן לא מתפרסם לבד, צריך להדביק אותו בעורך של Cloudflare וללחוץ Deploy.

`gift-check.js` מצליב את היישוב והרחוב עם data.gov.il, ואת שם המקום עם נתוני OpenStreetMap דרך Photon (photon.komoot.io, שימוש הוגן בלבד). תמונת ההזמנה נשמרת מוקטנת ב-`users/{uid}/invites/{eventId}`.
