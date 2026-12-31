// Localize helper-generated diagnostics. Never translate a model ID, path or user input.
const messages: Record<string, string> = {
  Headers: 'سرآیندها',
  Environment: 'متغیرهای محیطی',
  remote: 'راه دور',
  local: 'محلی',
  'User cancelled': 'کاربر لغو کرد',
  'Invalid repair ID': 'شناسهٔ تعمیر نامعتبر است',
  'Repair not found': 'تعمیر پیدا نشد',
  'Review terminal settings again': 'تنظیمات ترمینال را دوباره بررسی کنید',
  'Check OpenCode command precedence on PATH.': 'اولویت مسیر اجرای OpenCode را در PATH بررسی کنید.',
  'Bundled font checksum failed': 'یکپارچگی فایل قلم تأیید نشد',
  'Windows font verification failed': 'نصب قلم در ویندوز تأیید نشد',
  'OpenCode verification failed': 'راه‌اندازی OpenCode تأیید نشد',
  'OpenCode install failed. Check npm and PATH. Inspect partial installation before retrying.':
    'نصب OpenCode انجام نشد. پیش از تلاش دوباره نصب ناقص، npm و PATH را بررسی کنید.',
  'OpenCode installation changed or occupied': 'نصب OpenCode تغییر کرده یا مسیر آن اشغال است',
  'Font preference verification failed': 'تنظیم قلم تأیید نشد',
  'Operation failed': 'عملیات انجام نشد',
  'Check Windows input settings': 'تنظیمات ورودی ویندوز را بررسی کنید',
  'Check permissions.': 'مجوزها را بررسی کنید.',
  'Check PATH and use your original installer. No changes made.':
    'مسیر اجرا و نصب‌کنندهٔ اصلی را بررسی کنید. تغییری انجام نشد.',

  'Checking Persian support...': 'در حال بررسی نمایش فارسی',
  'Applying repairs...': 'در حال اعمال تغییرات',
  'Persian compatibility': 'بررسی سازگاری فارسی',
  'Preview only': 'پیش‌نمایش تغییرات',
  'PgDn for details': 'برای جزئیات PgDn را بزنید',
  'Continue without changes': 'ادامه بدون تغییر',
  '[F] Include display repairs': 'رفع مشکل نمایش [F]',
  'Apply listed repairs': 'اعمال تغییرات فهرست‌شده',
  '[T] Test typing': 'آزمایش تایپ [T]',
  'Repair applied': 'تغییرات اعمال شد',
  'Restart the terminal and OpenCode.': 'ترمینال و OpenCode را دوباره باز کنید.',
  'Check both samples on next launch.': 'در اجرای بعدی هر دو نمونه را بررسی کنید.',
  'Run /gcat-rtl in OpenCode.': 'در OpenCode دستور /gcat-rtl را اجرا کنید.',
  Continue: 'ادامه',
  'Type salaam in Persian': 'واژهٔ «سلام» را تایپ کنید',
  'Expected: سلام': 'نمونه: سلام',
  'Win + Space switches layouts.': 'برای تغییر زبان صفحه‌کلید Win + Space را بزنید.',
  'Unicode received correctly': 'متن درست دریافت شد',
  'Typing did not match': 'متن با نمونه یکسان نیست',
  'Check missing Persian keyboard': 'بررسی صفحه‌کلید فارسی',
  'Persian / فارسی - Choose a readable line': 'سطر خوانا را انتخاب کنید',
  '1   Persian - Compatibility': '۱   فارسی — حالت سازگار',
  '2   Persian - Native': '۲   فارسی — نمایش بومی',
  '[P] OpenCode Persian': 'راه‌اندازی فارسی در OpenCode [P]',
  '[F] Unreadable / Fix Persian': 'رفع مشکل نمایش فارسی [F]',
  'What do you see?': 'متن را چطور می‌بینید؟',
  '???? Question marks': 'علامت سؤال ????',
  'Boxes or missing letters': 'مربع یا حروف ناقص',
  'Garbled text': 'نویسه‌های نامفهوم',
  'Reversed or disconnected': 'حروف وارونه یا جدا از هم',
  'Cannot type Persian': 'نمی‌توانم فارسی تایپ کنم',
  'Check only / display works': 'نمایش درست است، فقط بررسی کن',
  'Display order': 'ترتیب نمایش',
  'Use lang calibrate and choose Compatibility.':
    'دستور gcat-helper lang calibrate را اجرا و حالت سازگار را انتخاب کنید.',
  'Check fonts on the local host. Use a UTF-8 locale on the remote host.':
    'قلم دستگاه محلی و تنظیمات UTF-8 دستگاه راه دور را بررسی کنید.',
  'Open Windows Terminal or VS Code.': 'از Windows Terminal یا VS Code استفاده کنید.',
  'Check locale charmap for UTF-8. Select a Persian-capable font in Terminal settings.':
    'با locale charmap تنظیمات UTF-8 را بررسی کنید و قلمی با پشتیبانی فارسی برگزینید.',
  'UTF-8 locale selected': 'محیط روی UTF-8 تنظیم شده است',
  'Use locale -a to choose an installed UTF-8 locale, then restart the shell.':
    'با locale -a یکی از محیط‌های UTF-8 نصب‌شده را انتخاب و پوسته را دوباره اجرا کنید.',
  'Check UTF-8 in the shell that launched the helper.': 'تنظیمات UTF-8 پوسته را بررسی کنید.',
  'DejaVu Sans Mono available': 'قلم DejaVu Sans Mono در دسترس است',
  'Fallback coverage unverified. Check the sample.':
    'پشتیبانی قلم جایگزین تأیید نشده است. نمونه را بررسی کنید.',
  'Target active Windows Terminal profile': 'نمایهٔ فعال Windows Terminal',
  'Target VS Code default User (all integrated terminals)':
    'تنظیمات کاربر پیش‌فرض VS Code برای همهٔ ترمینال‌های داخلی',
  'Select a Persian font manually if the profile is ambiguous.':
    'اگر نمایه مشخص نیست، قلم فارسی را دستی انتخاب کنید.',
  'Switch with Win + Space': 'تغییر زبان با Win + Space',
  'Try typing or enable Persian in keyboard settings.':
    'تایپ را امتحان کنید یا فارسی را به صفحه‌کلید اضافه کنید.',
  'Cannot verify Windows Terminal font fallback. Select DejaVu Sans Mono in the active profile manually.':
    'قلم جایگزین تأیید نشد. در نمایهٔ فعال Windows Terminal قلم DejaVu Sans Mono را دستی انتخاب کنید.',
  'Run lang calibrate and check the sample.': 'با gcat-helper lang calibrate نمونه را بررسی کنید.',
  'Restart shell for user PATH changes.': 'برای اعمال تغییرات PATH پوسته را دوباره باز کنید.',
  'Use UTF-8 in this console session': 'فعال‌سازی UTF-8 در این نشست',
  'Install bundled DejaVu Sans Mono for this user': 'نصب قلم همراه DejaVu Sans Mono برای این کاربر',
  'Add font fallback to terminal settings (restart)':
    'افزودن قلم جایگزین به ترمینال، نیازمند اجرای دوباره',
  'Add Persian Standard to user languages (Win + Space)':
    'افزودن صفحه‌کلید فارسی استاندارد به زبان‌های کاربر (Win + Space)',
  'Append private OpenCode directory to user PATH (restart)':
    'افزودن مسیر اختصاصی OpenCode به PATH کاربر، نیازمند اجرای دوباره',
  'Enable bundled OpenCode RTL and Persian reply guidance':
    'فعال‌سازی نمایش راست‌به‌چپ و راهنمای پاسخ فارسی در OpenCode',
  'HTTPS base URL': 'نشانی پایهٔ HTTPS',
  'Model ID': 'شناسهٔ مدل',
  'Server name': 'نام سرور',
  'Server URL': 'نشانی سرور',
  'Arguments · JSON array': 'آرگومان‌ها در آرایهٔ JSON',
  pass: 'موفق',
  warning: 'هشدار',
  unknown: 'نامشخص',
  failed: 'ناموفق',
  skipped: 'رد شده',
  terminal: 'ترمینال',
  encoding: 'کدگذاری',
  keyboard: 'صفحه‌کلید',
  display: 'نمایش',
  locale: 'تنظیمات منطقه‌ای',
  profile: 'نمایه',
  plugin: 'افزونه',
  opencode: 'OpenCode',
  utf8: 'کدگذاری UTF-8',
  font: 'قلم',
  shell: 'پوسته',
  path: 'مسیر اجرا',
  fallback: 'قلم جایگزین',
  interrupted: 'تعمیر نیمه‌تمام',
  upgrade: 'ارتقا',
  configured: 'پیکربندی شده',
  legacy: 'قدیمی',
  'needs attention': 'نیاز به بررسی',
  off: 'غیرفعال',
  on: 'فعال',
  'not installed': 'نصب نشده',
  loss: 'علامت سؤال',
  boxes: 'حروف ناقص',
  garbled: 'متن نامفهوم',
  order: 'ترتیب نمایش',
  native: 'نمایش بومی',
  compat: 'حالت سازگار',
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
export function doctorText(text: string): string {
  const check = /^([a-z0-9]+) \[(\w+)\] (.+)$/.exec(text)
  if (check) return localize(check[1]) + ' [' + localize(check[2]) + '] ' + doctorText(check[3])
  if (text.startsWith('+ ')) return '+ ' + doctorText(text.slice(2))
  return localize(text)
    .replace(
      /^Console input\/output (.+) \(not a visual test\)$/,
      'ورودی و خروجی $1، نیازمند بررسی چشمی',
    )
    .replace(/^PowerShell fallback: /, 'در PowerShell اجرا کنید: ')
    .replace(/^Glyph sample covered by /, 'پشتیبانی از حروف نمونه با قلم ')
    .replace(/^Reported (.+)$/, (_, name) => 'مشکل گزارش‌شده ' + localize(name))
    .replace(/^Last confirmed (.+)$/, (_, name) => 'آخرین تأیید ' + localize(name))
    .replace(
      /^OpenCode (.+?) \/ supported ([\d.]+)(.*)$/,
      (_, installed, v, hint) =>
        'OpenCode ' +
        localize(installed) +
        '، نسخهٔ پشتیبانی‌شده ' +
        v +
        (hint ? '، نصب‌کننده و PATH را بررسی کنید.' : ''),
    )
    .replace(
      /^(.+) \/ replies (on|off)$/,
      (_, state, value) => localize(state) + '، پاسخ فارسی ' + localize(value),
    )
    .replace(/^Install (.+) via npm \(network\)$/, 'نصب $1 از طریق npm با اینترنت')
    .replace(
      /^Upgrade npm OpenCode to (.+) \(network, separate from config restore\)$/,
      'ارتقای OpenCode به $1 با اینترنت، جدا از بازیابی تنظیمات',
    )
    .replace(
      /^Review interrupted repair .+ with doctor persian --undo (.+)$/,
      'آخرین تغییر را دستی بررسی کنید. بازگردانی مراحل تکمیل‌شده با gcat-helper doctor persian --undo $1',
    )
    .replace(/^Undo: /, 'بازگردانی با ')
    .replace('Check font', 'بررسی قلم')
    .replace('Check UTF-8', 'بررسی UTF-8')
}
export function localize(text: string): string {
  const stopped = /^Repair stopped at (\w+)\. (.+)$/.exec(text)
  if (stopped) return 'تعمیر در مرحلهٔ ' + localize(stopped[1]) + ' متوقف شد. ' + localize(stopped[2])
  if (Object.hasOwn(messages, text)) return messages[text]
  for (const [en, fa] of Object.entries(messages)) {
    if (text.endsWith(' · ' + en)) return text.slice(0, -en.length) + fa
  }
  return text
    .replace(
      /^Windows (\w+) failed\. Check policy and permissions, then rerun doctor persian\.$/,
      'عملیات $1 در ویندوز انجام نشد. مجوزها را بررسی و doctor persian را دوباره اجرا کنید.',
    )
    .replace(
      /^Partial repair\. Review doctor persian --undo /,
      'تعمیر ناقص است. برای بازگردانی بررسی کنید: doctor persian --undo ',
    )
    .replace(
      /^Undo stopped at (\w+)\. Check for external changes\. Repair /,
      'بازگردانی در مرحلهٔ $1 متوقف شد. تغییرات بیرونی را بررسی کنید. شناسهٔ تعمیر ',
    )
    .replace(/^(\d+) models available$/, '$1 مدل در دسترس است')
    .replace(/ verified$/, ' تأیید شد')
    .replace(/ failed\. Check installation and permissions\.$/, ' اجرا نشد. نصب و مجوزها را بررسی کنید.')
}
