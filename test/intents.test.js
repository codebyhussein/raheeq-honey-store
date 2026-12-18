"use strict";
// موجّه النوايا: أي صيغة سؤال لازم توصل للنيه الصح.
const test = require("node:test");
const assert = require("node:assert");
const R = require("../public/assistant-order.js");

const CASES = {
  price: ["بكام السدر", "السدر بكام", "سعر السدر كام", "سدرة بكام", "كام السدرة", "عايز اعرف سعر عسل السدر", "البرسيم بكام", "بكام البرسيم", "كام الموالح", "الشمع بكام", "بكام حبوب اللقاح", "الملكات بكام", "بكام الخلطة", "عسل المكسرات بكام"],
  budget: ["معايا ٣٠٠ جنيه اجيب ايه", "معايا 300 جنيه اخد ايه", "بـ٥٠٠ جنيه اجيب ايه", "ميزانيتي ٢٠٠ جنيه", "عندي ٤٠٠ جنيه اخد ايه", "في حدود ٢٥٠ جنيه"],
  gift: ["عايز حاجة للهدية", "عايز حاجه هديه", "عاوز هديه لحد", "هدية لماما", "عايز بوكس هدية"],
  best: ["انهي نوع احسن", "انهي أحسن نوع", "ايه افضل عسل", "الفرق بين السدر والبرسيم", "اختار ايه", "مقارنة بين الانواع"],
  deliveryTime: ["بتوصلوا امتى", "التوصيل بياخد كام يوم", "ميعاد التوصيل ايه", "يوصل امتي"],
  deliveryArea: ["بتوصلوا فين", "بتوصلوا اسكندرية", "التوصيل للمحافظات", "بتوصلوا المنصورة"],
  followup: ["عايز اتابع طلبي", "ازاي اطمن على طلبي", "حالة الطلب", "طلبي وصل فين"],
  qty: ["عايز ٢ كيلو", "نص كيلو", "ربع كيلو", "٣ كيلو"],
};

const fails = [];
for (const intent of Object.keys(CASES)) {
  for (const q of CASES[intent]) {
    const got = R.detectIntent(q).intent;
    if (got !== intent) fails.push(q + " → " + got + " (المتوقع " + intent + ")");
  }
}

test("كل صيغ السؤال بتوصل للنيه الصح", () => {
  assert.deepStrictEqual(fails, [], fails.join(" | "));
});

test("السعر بالاسم بيرجّع المنتج الصح", () => {
  const map = { "بكام السدر": "sidr", "البرسيم بكام": "bersim", "سدرة بكام": "sidr", "الشمع بكام": "wax", "بكام حبوب اللقاح": "pollen", "الملكات بكام": "royal" };
  for (const q of Object.keys(map)) assert.strictEqual(R.detectIntent(q).product, map[q], q);
});

test("الميزانية بتتقري من أي صيغة رقمية", () => {
  assert.strictEqual(R.detectIntent("معايا ٣٠٠ جنيه").amount, 300);
  assert.strictEqual(R.detectIntent("ميزانيتي 250 جنيه").amount, 250);
});
