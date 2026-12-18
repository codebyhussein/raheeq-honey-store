/* أرقام الموبايل الدولية: دولة + كود + الرقم من غير الصفر.
   الرقم بيتحفظ في الطلب كـ «+كود الدولة + الرقم» عشان يبقى واضح لواتساب وللإدارة. */
(function (global) {
  "use strict";
  var COUNTRIES = [
    { iso: "EG", name: "مصر", dial: "20", len: 10 },
    { iso: "SA", name: "السعودية", dial: "966", len: 9 },
    { iso: "AE", name: "الإمارات", dial: "971", len: 9 },
    { iso: "KW", name: "الكويت", dial: "965", len: 8 },
    { iso: "QA", name: "قطر", dial: "974", len: 8 },
    { iso: "BH", name: "البحرين", dial: "973", len: 8 },
    { iso: "OM", name: "عمان", dial: "968", len: 8 },
    { iso: "JO", name: "الأردن", dial: "962", len: 9 },
    { iso: "LB", name: "لبنان", dial: "961", len: 8 },
    { iso: "CH", name: "سويسرا", dial: "41", len: 9 },
    { iso: "DE", name: "ألمانيا", dial: "49", len: 10 },
    { iso: "GB", name: "بريطانيا", dial: "44", len: 10 },
    { iso: "US", name: "أمريكا", dial: "1", len: 10 }
  ];
  var AR = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };

  function flag(iso) {
    if (!iso || iso.length !== 2) return "";
    var a = 0x1F1E6 + (iso.toUpperCase().charCodeAt(0) - 65);
    var b = 0x1F1E6 + (iso.toUpperCase().charCodeAt(1) - 65);
    return String.fromCodePoint(a) + String.fromCodePoint(b);
  }
  function digits(v) {
    return String(v == null ? "" : v).replace(/[٠-٩۰-۹]/g, function (d) { return AR[d]; }).replace(/[^0-9]/g, "");
  }
  /* الرقم المحلي: بنشيل صفر البداية بس (لو موجود)، وأي أرقام تانية بتفضل زي ما هي. */
  function localDigits(raw) {
    var d = digits(raw);
    if (d.length > 1 && d.charAt(0) === "0") d = d.slice(1);
    return d;
  }
  function buildIntl(country, raw) {
    var c = country || COUNTRIES[0];
    var d = localDigits(raw);
    if (!d) return "";
    return "+" + c.dial + d;
  }
  /* تحقق مرن: بنسمح بسنة رقم زيادة أو ناقص حوالين الطول المعتاد، عشان ما نرفضش رقم حقيقي. */
  function valid(country, raw) {
    var c = country || COUNTRIES[0];
    var d = localDigits(raw);
    if (!d) return false;
    var lo = Math.max(6, c.len - 1), hi = Math.min(15 - c.dial.length, c.len + 1);
    return d.length >= lo && d.length <= hi;
  }
  function find(iso) {
    for (var i = 0; i < COUNTRIES.length; i++) if (COUNTRIES[i].iso === iso) return COUNTRIES[i];
    return COUNTRIES[0];
  }
  var api = { COUNTRIES: COUNTRIES, flag: flag, digits: digits, localDigits: localDigits, buildIntl: buildIntl, valid: valid, find: find };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.RKPhone = api;
})(typeof window !== "undefined" ? window : globalThis);
