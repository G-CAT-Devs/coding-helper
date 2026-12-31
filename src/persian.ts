// Localize helper-generated diagnostics. Never translate a model ID, path or user input.
const messages: Record<string, string> = {
  'Not installed': 'نصب نشده',
  Configured: 'پیکربندی شده',
  'Not configured': 'پیکربندی نشده',
  'Changed externally': 'تغییر بیرونی',
  'Refresh needed': 'نیاز به به‌روزرسانی',
  'Check file': 'فایل را بررسی کنید',
  'Legacy · review': 'نسخهٔ قدیمی، نیاز به بررسی',
  'Not tested': 'آزمایش نشده',
  'Not set': 'تنظیم نشده',
  'Saved in tool': 'ذخیره در ابزار',
  'Private helper key file': 'فایل خصوصی دستیار',
  'Authentication rejected. Check key and model access.':
    'کلید یا دسترسی مدل پذیرفته نشد. کلید و نشانی درگاه را بررسی کنید.',
  'API key required': 'کلید API را وارد کنید.',
  'Access denied': 'اجازهٔ دسترسی ندارید. دسترسی حساب را در پنل بررسی کنید.',
  'Quota or credit exhausted': 'سهمیه یا اعتبار تمام شده است. وضعیت حساب را در پنل ببینید.',
  'Payment or credit required': 'اعتبار کافی نیست. وضعیت حساب را در پنل بررسی کنید.',
  'Rate or quota limit': 'محدودیت درخواست یا سهمیه. وضعیت پنل را بررسی کنید.',
  'Rate limited': 'درخواست‌های زیادی فرستاده‌اید. کمی بعد دوباره تلاش کنید.',
  'Credential expired': 'کلید منقضی شده است. کلید جدیدی وارد کنید.',
  'Model or provider unavailable': 'مدل یا ارائه‌دهنده در دسترس نیست.',
  'Route or model unavailable': 'مسیر یا مدل پیدا نشد. نشانی و شناسهٔ مدل را بررسی کنید.',
  'Redirect refused': 'درگاه درخواست تغییر مسیر داد. نشانی نهایی را بررسی کنید.',
  'No usable models returned': 'درگاه مدل قابل استفاده‌ای برنگرداند.',
  'Invalid model catalogue': 'فهرست مدل‌های دریافتی معتبر نیست.',
  'DNS lookup failed': 'نشانی درگاه پیدا نشد. اتصال و تنظیمات DNS را بررسی کنید.',
  'Connection timed out': 'مهلت اتصال تمام شد. از فهرست آفلاین استفاده کنید یا دوباره تلاش کنید.',
  'Network or response error': 'اتصال برقرار نشد. اینترنت و نشانی درگاه را بررسی کنید.',
  'Verification connection failed': 'اتصال برای آزمون برقرار نشد.',
  'Incomplete or invalid streamed tool call': 'فراخوانی ابزار در پاسخ کامل نبود. مدل تأیید نشد.',
  'Invalid JSON response': 'درگاه پاسخ نامعتبر فرستاد.',
  'Gateway rejected request': 'درگاه درخواست را نپذیرفت.',
  'Unexpected response': 'قالب پاسخ نامعتبر است.',
  'OpenCode 2.x required. Check the installed version.':
    'برای فعال کردن افزونه نسخهٔ دوم OpenCode لازم است.',
  'Existing RTL plugin found. Keep only one enabled.':
    'یک افزونهٔ راست‌چین دیگر فعال است. ابتدا آن را غیرفعال کنید.',
  'OpenCode Persian configuration changed externally. Review the plugin and instructions.':
    'تنظیمات فارسی خارج از دستیار تغییر کرده است. افزونه و دستورالعمل‌ها را بررسی کنید.',
  'Disable G-CAT Persian first.': 'ابتدا حالت فارسی جی‌کت را غیرفعال کنید.',
  'Select a built opencode-rtl-fa directory.': 'پوشهٔ آمادهٔ اجرای opencode-rtl-fa را انتخاب کنید.',
  'Configure the G-CAT Codex profile first.': 'ابتدا نمایهٔ جی‌کت را در Codex پیکربندی کنید.',
  'Unset GCAT_API_KEY and GCAT_KEY before switching a saved key to a different gateway.':
    'پیش از تغییر درگاه متغیرهای GCAT_API_KEY و GCAT_KEY را پاک کنید.',
  'Use HTTPS or local HTTP without credentials or query parameters':
    'نشانی HTTPS را بدون رمز عبور یا پارامتر وارد کنید.',
  'No verification': 'مدل تأیید نشده',
  Enabled: 'فعال',
  Disabled: 'غیرفعال',
  enable: 'فعال‌سازی',
  disable: 'غیرفعال‌سازی',
  install: 'نصب',
  update: 'به‌روزرسانی',
  uninstall: 'حذف',
  register: 'ثبت',
}
export function localize(text: string) {
  if (Object.hasOwn(messages, text)) return messages[text]
  for (const [en, fa] of Object.entries(messages)) {
    if (text.endsWith(' · ' + en)) return text.slice(0, -en.length) + fa
  }
  return text
    .replace(/^(\d+) models available$/, '$1 مدل در دسترس است')
    .replace(/ verified$/, ' تأیید شد')
    .replace(/ failed\. Check installation and permissions\.$/, ' اجرا نشد. نصب و مجوزها را بررسی کنید.')
}
