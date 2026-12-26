export const STRINGS = {
  en: {
    welcome: "G-CAT Coding Tool Helper — load your G-CAT plan into your coding tools.",
    getKey: "Get an API key at",
    askKey: "Paste your G-CAT API key (input is stored only in ~/.gcat-helper/config.json): ",
    askLang: "UI language / زبان رابط  [1] English  [2] فارسی: ",
    askPlan: "Endpoint: [1] current (ai.gcat.ir)  [2] target (api.gcat.ir): ",
    askModel: "Model (Enter for the first available): ",
    askTools: "Tools to configure, comma-separated (claude, codex, opencode): ",
    askInstall: "Install missing tools with npm? [y/N]: ",
    done: "Done. Backups of every edited config were saved next to the originals.",
    noKey: "No API key yet. Run `gcat-helper auth <key>` or just `gcat-helper` for the wizard.",
  },
  fa: {
    welcome: "دستیار ابزار کدنویسی جی‌کت — پلن جی‌کت را روی ابزارهای کدنویسی‌ات بارگذاری کن.",
    getKey: "کلید API را از اینجا بگیر:",
    askKey: "کلید API جی‌کت را وارد کن (فقط در ~/.gcat-helper/config.json ذخیره می‌شود): ",
    askLang: "UI language / زبان رابط  [1] English  [2] فارسی: ",
    askPlan: "نقطهٔ اتصال: [1] فعلی (ai.gcat.ir)  [2] هدف (api.gcat.ir): ",
    askModel: "مدل (برای اولین مدل موجود Enter بزن): ",
    askTools: "ابزارها با کاما جدا شوند (claude, codex, opencode): ",
    askInstall: "ابزارهای نصب‌نشده با npm نصب شوند؟ [y/N]: ",
    done: "تمام شد. از هر فایل پیکربندیِ ویرایش‌شده، کنار خودش نسخهٔ پشتیبان ذخیره شد.",
    noKey: "هنوز کلید API ثبت نشده. `gcat-helper auth <key>` را اجرا کن یا برای ویزارد فقط `gcat-helper` را بزن.",
  },
};
export const t = (lang) => STRINGS[lang] || STRINGS.en;
