// Minimal i18n scaffold. English-first; add languages by extending `dictionary`.
// Replace with next-intl or i18next when needed.

const dictionary = {
  en: {
    "common.add": "Add",
    "common.cart": "Cart",
    "common.total": "Total",
    "customer.placeOrder": "Pay & Place Order",
    "bot.greet": "Hi! Welcome. Type MENU to see what we have today.",
    "bot.confirm": "Reply YES to confirm or NO to cancel.",
  },
  hi: {
    "common.add": "जोड़ें",
    "common.cart": "कार्ट",
    "common.total": "कुल",
    "customer.placeOrder": "भुगतान करें और ऑर्डर दें",
    "bot.greet": "नमस्ते! MENU टाइप करके मेन्यू देखें।",
    "bot.confirm": "पुष्टि के लिए YES, रद्द के लिए NO भेजें।",
  },
} as const;

export type Locale = keyof typeof dictionary;
export type TKey = keyof (typeof dictionary)["en"];

export function t(key: TKey, locale: Locale = "en"): string {
  return dictionary[locale][key] ?? dictionary.en[key];
}
