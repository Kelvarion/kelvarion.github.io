/* Google Play Data Safety scanner: reads pasted dependency files and manifests. No network, no storage. */
(function (root) {
'use strict';
/* The rows carry Google's own names, from the data types table in the Play Console help. */
var ROWS = {
  ids: ['Device or other IDs', 'Device or other IDs'], coarse: ['Location', 'Approximate location'], fine: ['Location', 'Precise location'],
  purchase: ['Financial info', 'Purchase history'], pay: ['Financial info', 'User payment info'],
  inter: ['App activity', 'App interactions'], ugc: ['App activity', 'Other user-generated content'], crash: ['App info and performance', 'Crash logs'], diag: ['App info and performance', 'Diagnostics'],
  perf: ['App info and performance', 'Other app performance data'], uid: ['Personal info', 'User IDs'], email: ['Personal info', 'Email address'], name: ['Personal info', 'Name'], phone: ['Personal info', 'Phone number'],
  photos: ['Photos and videos', 'Photos'], videos: ['Photos and videos', 'Videos'], voice: ['Audio files', 'Voice or sound recordings'], contacts: ['Contacts', 'Contacts'], calendar: ['Calendar', 'Calendar events'],
  sms: ['Messages', 'SMS or MMS'], health: ['Health and fitness', 'Health info'], fitness: ['Health and fitness', 'Fitness info'], files: ['Files and docs', 'Files and docs'], apps: ['App activity', 'Installed apps'], music: ['Audio files', 'Music files'], audio: ['Audio files', 'Other audio files']
};
var ORDER = ['ids', 'coarse', 'fine', 'inter', 'crash', 'diag', 'perf', 'purchase', 'pay', 'name', 'email', 'phone', 'uid', 'ugc', 'photos', 'videos', 'voice', 'music', 'audio', 'files', 'sms', 'contacts', 'calendar', 'health', 'fitness', 'apps'];
/* d: collected by default, says the maker. m: depends on how you use it. */
var SDKS = [
  { id: 'admob', name: 'Google Mobile Ads (AdMob)', npm: ['react-native-google-mobile-ads', 'expo-ads-admob', 'react-native-admob', '@react-native-admob/admob'], pub: ['google_mobile_ads', 'firebase_admob'], gradle: /^com\.google\.android\.gms:play-services-ads(-lite|-api)?$|^com\.google\.android\.libraries\.ads\.mobile\.sdk:ads-mobile-sdk$/, cls: /^com\.google\.android\.gms\.ads\.|^com\.google\.android\.libraries\.ads\./,
    d: { ids: 'Advertising ID and app set ID', coarse: 'the IP address, from which a place can be estimated', inter: 'app launches, taps and video views', diag: 'launch time, hang rate and energy use', crash: 'crash logs' }, m: { uid: 'identifiers of accounts signed in on the device, if there are any' }, shared: 'The maker writes “collects and shares”. Mark every row as shared too.', adid: true, ads: true,
    policy: 'Name Google AdMob, the Advertising ID, and that data is shared for ads.', src: 'https://developers.google.com/admob/android/privacy/play-data-disclosure' },
  { id: 'ga', name: 'Google Analytics for Firebase', npm: ['@react-native-firebase/analytics', 'expo-firebase-analytics'], pub: ['firebase_analytics'], gradle: /^com\.google\.firebase:firebase-analytics(-ktx)?$|^com\.google\.android\.gms:play-services-measurement(-api|-impl|-sdk)?$/, cls: /^com\.google\.android\.gms\.measurement\.AppMeasurement/,
    d: { ids: 'app-instance ID and Advertising ID', coarse: 'a rough place, from the masked IP address', inter: 'screen views and sessions', purchase: 'in-app purchases and subscriptions' }, m: { uid: 'the user ID, if you call setUserId' }, adid: true,
    policy: 'Name Google Analytics for Firebase and say what you measure.', src: 'https://support.google.com/analytics/answer/11582702' },
  { id: 'crashlytics', name: 'Firebase Crashlytics', npm: ['@react-native-firebase/crashlytics'], pub: ['firebase_crashlytics'], gradle: /^com\.google\.firebase:firebase-crashlytics(-ktx|-ndk)?$/, cls: /^com\.google\.firebase\.crashlytics\./,
    d: { crash: 'stack traces and the state of the app at a crash', diag: 'device details at a crash, from the sessions SDK it brings along', ids: 'an installation ID' }, m: { inter: 'when the app comes to the foreground, for session counts' }, brings: 'Firebase installations and Firebase sessions',
    policy: 'Say that crash reports go to Google (Firebase Crashlytics).', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'fcm', name: 'Firebase Cloud Messaging', npm: ['@react-native-firebase/messaging'], pub: ['firebase_messaging'], gradle: /^com\.google\.firebase:firebase-messaging(-ktx)?$/, cls: /^com\.google\.firebase\.messaging\./,
    d: { ids: 'a Firebase installation ID, from the installations SDK it brings along' }, m: {}, brings: 'Firebase installations and the POST_NOTIFICATIONS permission',
    policy: 'Say that a push token is kept to send notifications, and by whom.', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'fperf', name: 'Firebase Performance Monitoring', npm: ['@react-native-firebase/perf'], pub: ['firebase_performance'], gradle: /^com\.google\.firebase:firebase-perf(-ktx)?$/, cls: /^com\.google\.firebase\.perf\./,
    d: { diag: 'start time, network delay, CPU and memory use', coarse: 'the country, from the IP address', ids: 'a Firebase installation ID' }, m: {}, brings: 'Firebase installations, sessions and Remote Config', policy: 'Say that performance data goes to Google (Firebase).', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'fauth', name: 'Firebase Authentication', npm: ['@react-native-firebase/auth'], pub: ['firebase_auth', 'firebase_ui_auth'], gradle: /^com\.google\.firebase:firebase-auth(-ktx)?$/, cls: /^com\.google\.firebase\.auth\./,
    d: { uid: 'the account it creates for each user' }, m: { email: 'the email address, if people sign in with one', phone: 'the phone number, if people sign in with it', name: 'the display name, if you ask for it' }, account: true,
    policy: 'Say which sign-in data you keep. The maker also collects the IP address, for security.', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'revenuecat', name: 'RevenueCat', npm: ['react-native-purchases', 'react-native-purchases-ui'], pub: ['purchases_flutter', 'purchases_ui_flutter'], gradle: /^com\.revenuecat\.purchases:/, cls: /^com\.revenuecat\.purchases\./,
    d: { purchase: 'what each customer bought. The maker says that you must declare this' }, m: { coarse: 'the country, from the IP address. The maker says this “may apply”', inter: 'clicks on paywalls, if you use its paywall screens', ids: 'an advertising ID, if you use an integration that needs one', email: 'the email address, if you set customer attributes' },
    policy: 'Name RevenueCat and purchase history.', src: 'https://www.revenuecat.com/docs/platform-resources/google-platform-resources/google-plays-data-safety' },
  { id: 'sentry', name: 'Sentry', npm: ['@sentry/react-native', 'sentry-expo', '@sentry/capacitor'], pub: ['sentry_flutter', 'sentry'], gradle: /^io\.sentry:sentry(-android.*|-compose.*)?$/, cls: /^io\.sentry\./,
    d: { crash: 'errors and stack traces', diag: 'traces and device details that you turn on' }, m: { ids: 'a random ID for each installation', email: 'user details, if you attach them with setUser' },
    policy: 'Say that error reports go to Sentry.', src: 'https://docs.sentry.io/security-legal-pii/security/mobile-privacy/' },
  { id: 'onesignal', name: 'OneSignal', npm: ['react-native-onesignal', 'onesignal-expo-plugin'], pub: ['onesignal_flutter'], gradle: /^com\.onesignal:/, cls: /^com\.onesignal\./,
    d: { inter: 'sessions and clicks on notifications', purchase: 'purchases, if your app has in-app purchases', ids: 'a Firebase installation ID, from the Firebase Cloud Messaging it brings along' }, m: { email: 'the email address, if you add it', phone: 'the phone number, if you add it' }, brings: 'Firebase Cloud Messaging',
    policy: 'Name OneSignal and what you send it, tags included.', src: 'https://documentation.onesignal.com/docs/en/google-play-data-safety-requirements' },
  { id: 'appsflyer', name: 'AppsFlyer', npm: ['react-native-appsflyer'], pub: ['appsflyer_sdk'], gradle: /^com\.appsflyer:/, cls: /^com\.appsflyer\./,
    d: { ids: 'the Advertising ID', coarse: 'the IP address, turned into a region or city', inter: 'app launches', diag: 'launch time or battery level, against fraud', perf: 'other performance data, against fraud' }, m: { purchase: 'purchases, if you measure them', uid: 'a customer user ID, if you set one' }, adid: true, ad: true,
    policy: 'Name AppsFlyer, the Advertising ID and advertising measurement.', src: 'https://support.appsflyer.com/hc/en-us/articles/4417197430289' },
  { id: 'adjust', name: 'Adjust', npm: ['react-native-adjust'], pub: ['adjust_sdk'], gradle: /^com\.adjust\.sdk:/, cls: /^com\.adjust\.sdk\./,
    d: { ids: 'the Advertising ID, or the Android ID in its place', inter: 'sessions and app launches' }, m: { purchase: 'purchases, if you use purchase verification' }, adid: true, ad: true,
    policy: 'Name Adjust, the Advertising ID and advertising measurement.', src: 'https://help.adjust.com/en/article/google-play-data-safety' },
  { id: 'amplitude', name: 'Amplitude', npm: ['@amplitude/analytics-react-native', '@amplitude/react-native', '@amplitude/unified'], pub: ['amplitude_flutter'], gradle: /^com\.amplitude:/, cls: /^com\.amplitude\./,
    d: { inter: 'the events that you send', ids: 'a device ID, and the Advertising ID and app set ID if the app can read them', coarse: 'the IP address, which gives a city and a country' }, m: { uid: 'the user ID, if you set one' },
    policy: 'Name Amplitude and say what you measure.', src: 'https://github.com/amplitude/Amplitude-Kotlin/blob/main/android/src/main/java/com/amplitude/android/TrackingOptions.kt', srcNote: 'its source code' },
  { id: 'mixpanel', name: 'Mixpanel', npm: ['mixpanel-react-native'], pub: ['mixpanel_flutter'], gradle: /^com\.mixpanel\.android:/, cls: /^com\.mixpanel\.android\./,
    d: { inter: 'the events that you send', ids: 'a device ID', coarse: 'the IP address, which gives a city. You can switch this off' }, m: { uid: 'the user ID, if you call identify' },
    policy: 'Name Mixpanel and say what you measure.', src: 'https://docs.mixpanel.com/docs/tracking-methods/sdks/android' },
  { id: 'meta', name: 'Meta (Facebook) SDK', npm: ['react-native-fbsdk-next', 'react-native-fbsdk', 'expo-facebook', 'react-native-fbads'], adsIf: /audience-?_?network|fbads|^com\.facebook\.ads\./i, pub: ['facebook_audience_network', 'facebook_app_events', 'flutter_facebook_auth', 'flutter_facebook_app_events'], gradle: /^com\.facebook\.android:(facebook-|audience-network)/, cls: /^com\.facebook\.(FacebookActivity|FacebookContentProvider|CustomTab|internal\.FacebookInitProvider|ads\.)/,
    d: { inter: 'installs and app launches, logged by itself', purchase: 'purchases through Google Play, logged by itself', ids: 'the Advertising ID, unless you switch it off' }, m: { email: 'the email address, if people log in with Facebook', name: 'the name, if people log in with Facebook' }, shared: 'Meta uses these events for ads as well, so check “Shared” for each row.', adid: true, ad: true,
    policy: 'Name Meta, the Advertising ID and that events are used for ads.', src: 'https://developers.facebook.com/docs/app-events/getting-started-app-events-android' },
  { id: 'stripe', name: 'Stripe', npm: ['@stripe/stripe-react-native'], pub: ['flutter_stripe', 'stripe_android'], gradle: /^com\.stripe:(stripe|financial|identity|payment|paymentsheet|connect|crypto)/, cls: /^com\.stripe\.android\./,
    d: { inter: 'how people use the payment screen, for analytics and against fraud' }, m: { ids: 'device details, used against fraud', pay: 'card data. Google makes an exception if the payment service takes it straight from the user under its own terms', purchase: 'purchases, if your app or server keeps them' },
    policy: 'Name Stripe as the payment service, and what you keep yourself.', src: 'https://support.stripe.com/questions/stripe-mobile-sdk-privacy-details' },
  { id: 'exponotif', name: 'Expo Notifications', npm: ['expo-notifications'], pub: [], cls: /^expo\.modules\.notifications\./,
    d: { ids: 'a Firebase installation ID, from the Firebase Cloud Messaging it brings along. Expo also stores the push token if you use its push service' }, m: {}, brings: 'Firebase Cloud Messaging and the POST_NOTIFICATIONS permission',
    policy: 'Say that a push token is kept to send notifications, and by whom.', src: 'https://expo.dev/privacy-explained' },
  { id: 'expoupdates', name: 'Expo Updates', npm: ['expo-updates'], pub: [], cls: /^expo\.modules\.updates\./,
    d: {}, m: { ids: 'a random token for each installation, sent when the app asks for an update. Expo says that it does not identify the user' }, policy: 'Mention it if you declare the row.', src: 'https://expo.dev/privacy-explained' },
  { id: 'gsignin', name: 'Google Sign-In', npm: ['@react-native-google-signin/google-signin', 'expo-google-sign-in', '@codetrix-studio/capacitor-google-auth'], pub: ['google_sign_in'], gradle: /^com\.google\.android\.gms:play-services-auth$|^com\.google\.android\.libraries\.identity\.googleid:/, cls: /^com\.google\.android\.gms\.auth\.api\.signin\./,
    d: {}, m: { name: 'the name, if it goes to your server', email: 'the email address, if it goes to your server', uid: 'the Google account ID, if it goes to your server' }, account: true, own: 'Google has no Data Safety page for this SDK, so these rows are our reading.',
    policy: 'Say which profile fields you keep.', src: 'https://support.google.com/googleplay/android-developer/answer/10787469' },
  { id: 'backend', name: 'Supabase or Firebase database', npm: ['@supabase/supabase-js', '@react-native-firebase/firestore', '@react-native-firebase/database', '@react-native-firebase/storage'], pub: ['supabase_flutter', 'supabase', 'cloud_firestore', 'firebase_database', 'firebase_storage'], gradle: /^com\.google\.firebase:firebase-(firestore|database|storage)(-ktx)?$|^io\.github\.jan-tennert\.supabase:/, cls: /^com\.google\.firebase\.(firestore|database|storage)\./,
    d: {}, m: { ugc: 'whatever people type or upload', email: 'the email address, if people have accounts', uid: 'the account, if people have one' }, account: true, own: 'This is your own data, so no maker can list the rows. Go through your tables.',
    policy: 'List what you store, and for how long.', src: 'https://support.google.com/googleplay/android-developer/answer/10787469' }
];
var ADLIB = { npm: ['expo-tracking-transparency'], pub: ['advertising_id'], gradle: /^com\.google\.android\.gms:play-services-ads-identifier$/ };
/* Permissions that these packages add on Android, read from the published packages. plugin: only through their config plugin. */
var ADDS = { 'expo-location': ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'], 'expo-camera': ['CAMERA'], 'expo-image-picker': ['CAMERA'], 'expo-contacts': ['READ_CONTACTS'], 'expo-calendar': ['READ_CALENDAR'] };
var AD = 'com.google.android.gms.permission.AD_ID';
var PERMS = {};
PERMS[AD] = { rows: ['ids'], text: 'The app can read the Advertising ID. Say yes in the separate Advertising ID declaration on the App content page. Or take the permission out and say no.', fix: '<uses-permission\n    android:name="com.google.android.gms.permission.AD_ID"\n    tools:node="remove" />' };
PERMS.ACCESS_FINE_LOCATION = { rows: ['fine'], text: 'Declare precise location if the position leaves the phone.' };
PERMS.ACCESS_COARSE_LOCATION = { rows: ['coarse'], text: 'Declare approximate location if the position leaves the phone.' };
PERMS.ACCESS_BACKGROUND_LOCATION = { rows: ['fine'], text: 'Google asks for a separate declaration with a video before it lets an app use the location in the background.' };
PERMS.CAMERA = { rows: ['photos', 'videos'], text: 'Declare photos or videos if they are uploaded. A picture that stays on the phone does not count.' };
PERMS.READ_CONTACTS = { rows: ['contacts'], text: 'Declare contacts if any of them leave the phone, also for “find your friends”.' };
PERMS.RECORD_AUDIO = { rows: ['voice'], text: 'Declare voice or sound recordings if audio is sent anywhere, for example to turn speech into text.' };
PERMS.READ_CALENDAR = { rows: ['calendar'], text: 'Declare calendar events if they leave the phone.' };
PERMS.READ_MEDIA_IMAGES = { rows: ['photos'], text: 'Declare photos if they are uploaded. Google also has a separate declaration for broad access to photos and videos.' };
PERMS.READ_MEDIA_VIDEO = { rows: ['videos'], text: 'Declare videos if they are uploaded. Google also has a separate declaration for broad access to photos and videos.' };
PERMS.POST_NOTIFICATIONS = { rows: [], text: 'This permission has no row of its own. The push token behind it does: see Device or other IDs.' };
PERMS.READ_SMS = { rows: ['sms'], text: 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', restricted: true };
PERMS.RECEIVE_SMS = { rows: ['sms'], text: 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', restricted: true };
PERMS.RECEIVE_MMS = { rows: ['sms'], text: 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', restricted: true };
PERMS.RECEIVE_WAP_PUSH = { rows: ['sms'], text: 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', restricted: true };
PERMS.SEND_SMS = { rows: ['sms'], text: 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', restricted: true };
PERMS.WRITE_SMS = { rows: ['sms'], text: 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', restricted: true };
PERMS.READ_CALL_LOG = { rows: ['contacts'], text: 'Restricted by Google. Only the default Phone or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Google counts call history under Contacts: declare it if any of it leaves the phone.', restricted: true };
PERMS.WRITE_CALL_LOG = { rows: ['contacts'], text: 'Restricted by Google. Only the default Phone or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Google counts call history under Contacts: declare it if any of it leaves the phone.', restricted: true };
PERMS.PROCESS_OUTGOING_CALLS = { rows: ['contacts'], text: 'Restricted by Google. Only the default Phone or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Google counts call history under Contacts: declare it if any of it leaves the phone.', restricted: true };
PERMS.BODY_SENSORS = { rows: ['health', 'fitness'], text: 'Google reviews every app that asks for body sensors. Declare health info or fitness info if any reading leaves the phone.' };
PERMS.BODY_SENSORS_BACKGROUND = { rows: ['health', 'fitness'], text: 'Google reviews every app that asks for body sensors. Declare health info or fitness info if any reading leaves the phone.' };
PERMS['health.*'] = { rows: ['health', 'fitness'], text: 'Google reviews every app that asks for health data, and has a declaration for it in Play Console. Declare health info or fitness info if any of it leaves the phone.' };
PERMS.ACTIVITY_RECOGNITION = { rows: ['fitness'], text: 'Declare fitness info if steps or activities leave the phone.' };
PERMS.QUERY_ALL_PACKAGES = { rows: ['apps'], text: 'Restricted by Google to apps that must know every other app on the phone, with a declaration in Play Console. Declare installed apps if the list leaves the phone.', restricted: true };
PERMS.MANAGE_EXTERNAL_STORAGE = { rows: ['files'], text: 'Restricted by Google to apps that cannot work without access to all files, with a declaration in Play Console. Declare files and docs if any of them are uploaded.', restricted: true };
PERMS.REQUEST_INSTALL_PACKAGES = { rows: [], text: 'Restricted by Google to apps whose main purpose includes sending, receiving or installing app packages. It has no row of its own.', restricted: true };
PERMS.USE_EXACT_ALARM = { rows: [], text: 'Restricted by Google to apps that need exact timing at their core, such as an alarm or a calendar, with a declaration in Play Console. It has no row of its own.', restricted: true };
PERMS.USE_FULL_SCREEN_INTENT = { rows: [], text: 'From Android 14 on, only alarm and calling apps get this by themselves, and Google has a declaration for it. It has no row of its own.' };
PERMS.READ_PHONE_NUMBERS = { rows: ['phone'], text: 'Declare the phone number if it leaves the phone.' };
PERMS.READ_PHONE_STATE = { rows: ['phone', 'ids'], text: 'Declare the phone number or device IDs if the app sends either of them.' };
PERMS.GET_ACCOUNTS = { rows: ['email'], text: 'The account list usually holds email addresses. Declare them if any leave the phone.' };
PERMS.WRITE_CONTACTS = { rows: ['contacts'], text: 'Declare contacts if any of them leave the phone.' };
PERMS.WRITE_CALENDAR = { rows: ['calendar'], text: 'Declare calendar events if they leave the phone.' };
PERMS.READ_EXTERNAL_STORAGE = { rows: ['photos', 'videos', 'files'], text: 'Opens the shared storage on older Android versions. Declare what the app uploads from it: photos, videos or files.' };
PERMS.WRITE_EXTERNAL_STORAGE = { rows: ['photos', 'videos', 'files'], text: 'Opens the shared storage on older Android versions. Declare what the app uploads from it: photos, videos or files.' };
PERMS.READ_MEDIA_VISUAL_USER_SELECTED = { rows: ['photos', 'videos'], text: 'Declare photos or videos if the ones that the user picked are uploaded.' };
PERMS.READ_MEDIA_AUDIO = { rows: ['music', 'audio'], text: 'Declare music files or other audio files if they are uploaded.' };
PERMS.ACCESS_MEDIA_LOCATION = { rows: ['fine'], text: 'Lets the app read where a photo was taken. Declare precise location if that leaves the phone.' };

/* Takes comments out. A text in quotes stays as it is: in "src/*.ts" the slash and star are a path pattern and start no comment. */
function strip(s) {
  var o = '', i = 0, j, e;
  while (i < s.length) {
    if (s[i] === '"' || s[i] === "'") {
      for (j = i + 1; j < s.length && s[j] !== s[i] && s[j] !== '\n'; j++) if (s[j] === '\\') j++;
      if (s[j] === s[i]) { o += s.slice(i, j + 1); i = j + 1; continue; }
    }
    if (s.substr(i, 4) === '<!--') { e = s.indexOf('-->', i + 4); i = e < 0 ? i + 4 : e + 3; o += ' '; }
    else if (s.substr(i, 2) === '/*') { e = s.indexOf('*/', i + 2); if (e < 0) { o += '/*'; i += 2; } else { i = e + 2; o += ' '; } }
    else if (s.substr(i, 2) === '//' && (i === 0 || /[\s;{,]/.test(s[i - 1]))) { while (i < s.length && s[i] !== '\n') i++; }
    else o += s[i++];
  }
  return o;
}
function braces(s, i) { var d = 0, q = false; for (; i < s.length; i++) { if (s[i] === '"' && s[i - 1] !== '\\') q = !q; if (q) continue; if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) return i; } return s.length; }
function read(text) {
  var raw = String(text || '').slice(0, 2000000), s = strip(raw), r = { npm: [], pub: [], gradle: [], perms: {}, removed: {}, cls: [], kinds: [], catalog: false, plugins: [] }, m, re, i;
  /* package.json, whole or in part */
  re = /"(dependencies|optionalDependencies|peerDependencies)"\s*:\s*\{/g;
  while ((m = re.exec(s))) { i = s.indexOf('{', m.index); var b = s.slice(i + 1, braces(s, i)), k, kr = /"((?:@[\w.-]+\/)?[\w.-]+)"\s*:\s*"[^"]*"/g; while ((k = kr.exec(b))) add(r.npm, k[1]); kind('package.json'); }
  if (/"dependencies"\s*:\s*\{\s*\}/.test(s)) kind('package.json');
  /* Expo app.json */
  if ((m = /"blockedPermissions"\s*:\s*\[([^\]]*)\]/.exec(s))) names(m[1]).forEach(function (p) { r.removed[short(p)] = true; });
  if ((m = /"permissions"\s*:\s*\[([^\]]*)\]/.exec(s))) { names(m[1]).forEach(function (p) { r.perms[short(p)] = 'app.json'; }); kind('app.json'); }
  /* pubspec.yaml */
  if (/^dependencies:\s*$/m.test(raw)) {
    kind('pubspec.yaml'); var on = false, ind = null;
    raw.split(/\r?\n/).forEach(function (l) { l = l.replace(/(^|\s)#.*$/, ''); var x; if (/^\S/.test(l)) { on = /^(dependencies|dependency_overrides):\s*$/.test(l) && !/overrides/.test(l); ind = null; return; } if (on && (x = /^(\s+)([a-z_][a-z0-9_]*)\s*:/.exec(l))) { if (ind === null) ind = x[1].length; if (x[1].length === ind) add(r.pub, x[2]); } });
  }
  /* Gradle files, version catalogs and the output of "gradlew dependencies" */
  s.split(/\r?\n/).forEach(function (l) {
    if (/^\s*(test|androidTest|debug|lint|ksp|kapt|annotationProcessor|coreLibraryDesugaring|classpath)\w*\s*[ (]/.test(l) && !/^\s*[+|\\]/.test(l)) return;
    if (/^\s*<|android:name/.test(l)) return;
    var x, g = /(?:^|["'\s(])([a-zA-Z][\w-]*(?:\.[\w-]+)+):([A-Za-z][\w.-]*)(?=[:"'\s)]|$)/g; while ((x = g.exec(l))) add(r.gradle, x[1] + ':' + x[2]);
    if ((x = /group\s*[:=]\s*["']([\w.-]+)["']\s*,\s*name\s*[:=]\s*["']([\w.-]+)["']/.exec(l))) add(r.gradle, x[1] + ':' + x[2]);
    if (/^\s*(implementation|api|runtimeOnly|compileOnly)\s*\(?\s*(platform\s*\(\s*)?libs\./.test(l)) r.catalog = true;
    if (/^\s*(implementation|api|runtimeOnly)\b/.test(l) || /^\s*(plugins|dependencies|android)\s*\{/.test(l)) kind('build.gradle');
  });
  if (r.gradle.length && r.kinds.indexOf('build.gradle') < 0) kind('Gradle dependency list');
  /* AndroidManifest.xml */
  re = /<uses-permission(?:-sdk-23)?\b([^>]*)>/g;
  while ((m = re.exec(s))) { kind('AndroidManifest.xml'); var n = /android:name\s*=\s*["']([^"']+)["']/.exec(m[1]); if (!n) continue; n = short(n[1]); if (/tools:node\s*=\s*["']remove/.test(m[1])) r.removed[n] = true; else r.perms[n] = 'AndroidManifest.xml'; }
  if (/<manifest\b/.test(s)) kind('AndroidManifest.xml');
  if (r.kinds.indexOf('AndroidManifest.xml') >= 0) { re = /<(?:activity|service|receiver|provider|meta-data)\b[^>]*?android:name\s*=\s*["']([^"']+)["']/g; while ((m = re.exec(s))) { m[1].split(':').forEach(function (c) { add(r.cls, c); }); } }
  if (!r.kinds.length && (m = raw.match(/android\.permission\.(?:health\.)?[A-Z_]+|com\.google\.android\.gms\.permission\.AD_ID/g))) { m.forEach(function (p) { r.perms[short(p)] = 'the text'; }); kind('permission list'); }
  return r;
  function kind(k) { if (r.kinds.indexOf(k) < 0) r.kinds.push(k); }
}
function add(a, v) { if (a.indexOf(v) < 0) a.push(v); }
function names(s) { return (s.match(/"([^"]+)"/g) || []).map(function (x) { return x.slice(1, -1); }); }
function short(p) { return p.replace(/^android\.permission\./, ''); }

function scan(text) {
  var r = read(text), out = { kinds: r.kinds, sdks: [], perms: [], rows: [], other: [], catalog: r.catalog, ads: false, account: false, warnings: [] }, known = {}, rows = {};
  function row(id, why, sure, shared) { var x = rows[id] = rows[id] || { id: id, group: ROWS[id][0], name: ROWS[id][1], why: [], sure: false, shared: false }; if (!x.why.some(function (w) { return w.by === why.by; })) x.why.push(why); x.sure = x.sure || sure; x.shared = x.shared || !!shared; }
  SDKS.forEach(function (d) {
    var hit = [];
    r.npm.forEach(function (n) { if (d.npm.indexOf(n) >= 0) { hit.push(n); known[n] = 1; } }); r.pub.forEach(function (n) { if (d.pub.indexOf(n) >= 0) { hit.push(n); known[n] = 1; } });
    if (d.gradle) r.gradle.forEach(function (n) { if (d.gradle.test(n)) { hit.push(n); known[n] = 1; } });
    if (!hit.length) { var c = r.cls.filter(function (n) { return d.cls.test(n); })[0]; if (c) hit.push(c); }
    if (!hit.length) return;
    out.sdks.push({ def: d, hits: hit }); out.ads = out.ads || !!d.ads || !!(d.adsIf && hit.concat(r.cls).some(function (n) { return d.adsIf.test(n); })); out.account = out.account || !!d.account;
    Object.keys(d.d).forEach(function (k) { row(k, { by: d.name, what: d.d[k], sure: true }, true, d.shared); });
    Object.keys(d.m).forEach(function (k) { row(k, { by: d.name, what: d.m[k], sure: false }, false, d.id === 'admob'); });
  });
  var lib = r.npm.concat(r.pub).filter(function (n) { return ADLIB.npm.indexOf(n) >= 0 || ADLIB.pub.indexOf(n) >= 0; }).concat(r.gradle.filter(function (n) { return ADLIB.gradle.test(n); }));
  lib.forEach(function (n) { known[n] = 1; });
  var bringers = out.sdks.filter(function (x) { return x.def.adid; }).map(function (x) { return x.def.name; });
  /* permissions: named in the paste, or added by a package in it */
  var seen = {};
  Object.keys(r.perms).forEach(function (p) { seen[p] = { from: 'in ' + r.perms[p], sure: true }; });
  r.npm.forEach(function (n) { (ADDS[n] || []).forEach(function (p) { if (!seen[p]) seen[p] = { from: 'added by ' + n, sure: true }; known[n] = 1; }); });
  if (!seen[AD] && (bringers.length || lib.length)) seen[AD] = { from: 'added by ' + bringers.concat(lib).slice(0, 3).join(', '), sure: true };
  var health = Object.keys(seen).filter(function (p) { return /^health\./.test(p) && !r.removed[p]; });
  if (health.length) seen['health.*'] = { from: seen[health[0]].from + ': ' + health.map(function (p) { return p.slice(7); }).join(', '), sure: true };
  Object.keys(PERMS).forEach(function (p) {
    if (!seen[p]) return; if (r.removed[p]) { out.removed = (out.removed || []).concat(p); return; }
    var by = p === 'health.*' ? 'Health permissions' : p;
    out.perms.push({ name: by, from: seen[p].from, restricted: !!PERMS[p].restricted, text: PERMS[p].text, fix: p === AD ? PERMS[p].fix : null, rows: PERMS[p].rows });
    PERMS[p].rows.forEach(function (k) { row(k, { by: p === AD ? 'AD_ID permission' : by === p ? p + ' permission' : by, what: p === AD ? 'the app can read the Advertising ID' : 'only if it leaves the phone', sure: p === AD }, p === AD, false); });
  });
  if (r.removed[AD] && out.sdks.length) out.warnings.push('The AD_ID permission is taken out, so the Advertising ID falls away. Installation IDs from Firebase and others are still a row under Device or other IDs.');
  if (r.removed[AD] && out.sdks.some(function (x) { return x.def.ads; })) out.warnings.push('Without the Advertising ID, AdMob can only show ads that are not personalised by it. Expect lower earnings.');
  if (r.catalog) out.warnings.push('Your Gradle file takes its libraries from a version catalog (<code>libs.…</code>), and the names are not in it. Paste <code>gradle/libs.versions.toml</code> below it.');
  out.rows = ORDER.filter(function (k) { return rows[k]; }).map(function (k) { return rows[k]; });
  out.otherPerms = Object.keys(seen).filter(function (p) { return !PERMS[p] && !/^health\./.test(p) && !r.removed[p]; });
  out.adid = out.perms.some(function (p) { return p.name === AD; });
  out.total = r.npm.length + r.pub.length + r.gradle.length; out.other = r.npm.concat(r.pub, r.gradle).filter(function (n) { return !known[n] && !/^(react|react-native|expo|react-dom|flutter|cupertino_icons|flutter_lints|meta|intl|path)$/.test(n) && !/^(androidx\.|org\.jetbrains\.kotlin|com\.google\.android\.material:|junit:|com\.google\.android\.gms:play-services-(base|basement|tasks|oss-licenses|measurement-)|com\.google\.firebase:firebase-(bom|common|components|annotations|encoders|datatransport|measurement-connector|iid-interop|.*-interop)|com\.facebook\.react:|firebase_core$|@react-native-firebase\/app$)/.test(n) && !(rows.ids && /firebase-(installations|sessions|config)$/.test(n)); });
  out.empty = !r.kinds.length;
  return out;
}
function markdown(o, done) {
  var L = ['# Google Play Data Safety checklist', '', 'Read from: ' + (o.kinds.join(', ') || 'nothing') + '. SDKs found: ' + o.sdks.length + '. Rows to check: ' + o.rows.length + '.', ''];
  if (o.rows.length) { L.push('## Rows in Play Console', ''); o.rows.forEach(function (r) { L.push('- [' + (done && done[r.id] ? 'x' : ' ') + '] **' + r.group + ' > ' + r.name + '**' + (r.sure ? '' : ' (depends on your use)') + (r.shared ? ' - collected and shared' : '')); r.why.forEach(function (w) { L.push('  - ' + w.by + ': ' + w.what); }); }); L.push(''); }
  L.push('## Declarations and links', ''); decl(o).forEach(function (d) { L.push('- [ ] ' + d.replace(/<[^>]+>/g, '')); }); L.push('');
  if (o.sdks.length) { L.push('## Privacy policy', ''); o.sdks.forEach(function (s) { L.push('- [ ] ' + s.def.name + ': ' + s.def.policy + ' Source: ' + s.def.src); }); L.push(''); }
  if (o.otherPerms.length) L.push('Permissions not checked by this tool: ' + o.otherPerms.join(', '), '');
  if (o.other.length) L.push('Not in the list of this scanner, look these up yourself: ' + o.other.join(', '), '');
  L.push('Static scan of pasted dependencies and manifest. Check transitive libraries in your merged manifest before you submit.', 'https://kelvarionworks.com/tools/play-data-safety-scanner/');
  return L.join('\n');
}
function decl(o) {
  var a = [];
  a.push(o.adid ? 'Advertising ID declaration: <strong>Yes</strong>, as long as the AD_ID permission is in the merged manifest.' : 'Advertising ID declaration: <strong>No</strong>, if the merged manifest has no AD_ID permission either.');
  if (o.ads) a.push('Ads declaration: <strong>Yes, my app contains ads</strong>.');
  else if (o.other.length) a.push('Ads declaration: no ad SDK that this tool knows is in here. Say yes if one of the packages it does not know shows ads.');
  a.push('Privacy policy: a public web page, not a PDF, that opens without a login. Link it in Play Console and inside the app. An app that collects nothing needs one too.');
  a.push(o.account ? 'Account deletion: you use a library that can create accounts. If people can sign up in your app, Google wants a way to delete the account in the app, and a web address for it.' : 'Account deletion: only needed if people can create an account in your app.');
  return a;
}
var api = { knows: { sdks: SDKS.length, perms: Object.keys(PERMS).length }, scan: scan, markdown: markdown, declarations: decl, SDKS: SDKS };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KWPlay = api;
})(typeof window !== 'undefined' ? window : this);
