// נתוני ארבעת האתרים. מתעדכן פעם בחודש על ידי משימה מתוזמנת. לערוך רק ערכים, לא מבנה.
window.GIFT_DATA = {
  "updated": "2026-12-23",
  "sites": {
    "calculatzia": {
      "checked": "2026-12-23", "active": true, "url": "https://www.calculatzia.com/matana.html",
      "region": {"center": 400, "sharon": 400, "jerusalem": 360, "north": 320, "south": 320},
      "level": {"standard": 1, "premium": 1.25, "luxury": 1.4},
      "venue": {"hall": 1, "restaurant": 0.85, "home": 0.55, "synagogue": 0.5},
      "season": {"summer": 1.1, "winter": 0.92},
      "day": {"thursday": 1.05, "friday": 1.05, "saturday": 1, "midweek": 0.95},
      "event": {"wedding": 1, "henna": 0.85, "bar": 0.85, "brit": 0.7},
      "closeness": {"acquaintance": 1, "friend": 1.2, "close": 1.5, "best": 2.2, "far": 1.35, "near": 1.8, "first": 2.8},
      "kid": 0.6, "notAttending": 0.45, "giftIndexYearly": 1.06
    },
    "karamel": {
      "checked": "2026-12-23", "active": true, "url": "https://www.karamel.co.il/כמה_כסף_לתת_לאירוע.asp",
      "event": {"wedding": 400, "bar": 300, "brit": 250, "birthday": 200, "henna": 250, "other": 200},
      "closeness": {"first": 1.65, "extended": 1.2, "close": 1.15, "distant": 0.9, "colleague": 0.9, "manager": 1.05, "acquaintance": 0.85, "neighbor": 0.85},
      "kid": 0.5
    },
    "wedly": {
      "checked": "2026-12-23", "active": true, "url": "https://www.wedly.co.il/tools/wedding-gift-calculator",
      "range": {
        "wedding": {"coworker": [300, 450], "friend": [400, 700], "closeFriend": [500, 800], "family": [800, 1500]},
        "bar": {"coworker": [250, 350], "friend": [300, 400], "closeFriend": [300, 450], "family": [400, 600]},
        "brit": {"coworker": [250, 350], "friend": [300, 400], "closeFriend": [300, 400], "family": [300, 500]}
      },
      "couple": 1.6, "vibe": {"modest": 0.9, "standard": 1, "luxury": 1.2}
    },
    "tachles": {
      "checked": "2026-12-23", "active": true, "url": "https://www.tachles-kama.co.il/wedding-gift",
      "plate": {"wedding": 320, "event": 220},
      "min": {"wedding": 200, "event": 50}, "max": 600,
      "blessing": {"acquaintance": 0.1, "friend": 0.4, "close": 0.8, "family": 1.3},
      "kid": 0.5, "extraAdult": 0.5
    }
  },
  "history": [
    {"date": "2026-12-23", "note": "בדיקה ראשונה. כל ארבעת האתרים נקראו ונבדקו."}
  ]
};
