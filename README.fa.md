# دستیار ابزار کدنویسی جی‌کت

**یک کلید، همهٔ ابزارهای کدنویسی.** این دستیار پلن [جی‌کت](https://gcat.ir) را
روی ابزارهای کدنویسی محبوبت بارگذاری می‌کند: اجراش کن، راهنمای روی صفحه را
دنبال کن، و خودش ابزارها را نصب، پلن را پیکربندی و سرورهای MCP را مدیریت می‌کند.

```bash
# اجرا مستقیم در ترمینال (Node.js نسخهٔ ۱۸ یا بالاتر)
npx @g-cat/coding-helper

# یا نصب سراسری برای استفادهٔ مکرر
npm install -g @g-cat/coding-helper
gcat-helper
```

کلید API را از [ai.gcat.ir](https://ai.gcat.ir) بگیر — یک نقطهٔ اتصال سازگار با
OpenAI و یک کلید برای Claude، GPT، Gemini، DeepSeek و بقیه.

## ویزارد چه می‌کند؟

۱. انتخاب زبان رابط — English / فارسی
۲. انتخاب نقطهٔ اتصال — فعلی (`ai.gcat.ir`) یا هدف (`api.gcat.ir`)
۳. وارد کردن کلید API جی‌کت (فقط در `~/.gcat-helper/config.json` با دسترسی `0600` ذخیره می‌شود)
۴. انتخاب مدل از فهرست زندهٔ مدل‌ها (`GET /v1/models`)
۵. انتخاب ابزارها — ابزارهای نصب‌نشده می‌توانند خودکار با npm نصب شوند
۶. بارگذاری پلن روی هر ابزار (پیکربندی موجود ادغام می‌شود، هرگز بازنویسی نمی‌شود؛
   کنار هر فایل ویرایش‌شده نسخهٔ پشتیبان زمان‌دار ذخیره می‌شود)
۷. همگام‌سازی اختیاری سرورهای MCP با ابزارها

## ابزارهای پشتیبانی‌شده

| ابزار | فایل پیکربندی | نحوهٔ بارگذاری جی‌کت |
|---|---|---|
| **Claude Code** | `~/.claude/settings.json` | متغیرهای `ANTHROPIC_BASE_URL` و `ANTHROPIC_AUTH_TOKEN` و مدل |
| **Codex** | `~/.codex/config.toml` | بلوک `[model_providers.gcat]`، کلید از `GCAT_API_KEY` |
| **OpenCode** | `~/.config/opencode/opencode.json` | ارائه‌دهندهٔ `provider.gcat` |

برای هر ابزار سازگار دیگری: `gcat-helper env` خروجی‌های شل را چاپ می‌کند.

## دستورها

```bash
gcat-helper                          # ویزارد تعاملی
gcat-helper auth <key>               # ذخیرهٔ کلید و بارگذاری دوباره روی ابزارها
gcat-helper auth --plan api          # سوییچ ai.gcat.ir ← api.gcat.ir بدون نصب دوباره
gcat-helper status                   # پلن، کلید (پوشیده)، مدل، ابزارها، سرورهای MCP
gcat-helper models                   # مدل‌های در دسترس کلید تو
gcat-helper tools                    # شناسایی ابزارهای نصب‌شده
gcat-helper install claude codex     # نصب ابزارهای غایب با npm
gcat-helper configure claude opencode --model <model> [--dry-run]
gcat-helper unconfigure claude       # حذف کلیدهای جی‌کت (پشتیبان‌ها می‌مانند)
gcat-helper mcp add <name> --command <cmd> --args "<args>"   # یا --url <url>
gcat-helper mcp list | remove <name> | sync
gcat-helper doctor                   # بررسی سلامت — وقتی چیزی خراب شد اول این را اجرا کن
gcat-helper env                      # خروجی‌های شل برای ابزارهای عمومی
```

کلید می‌تواند از متغیر محیطی `GCAT_API_KEY` هم بیاید؛ در آن صورت هرگز روی دیسک
نوشته نمی‌شود.

## مسیریابی

امروز API عمومی `https://ai.gcat.ir/v1` است. در معماری هدف، پنل به
`panel.gcat.ir` می‌رود و `https://api.gcat.ir/v1` تنها نقطهٔ اتصال عمومی LLM
می‌شود. دستیار هر دو را به‌صورت پلن نام‌دار دارد تا سوییچ با یک دستور انجام
شود — [docs/ROUTING.md](docs/ROUTING.md) را ببین.

## مجوز

MIT © G-CAT
