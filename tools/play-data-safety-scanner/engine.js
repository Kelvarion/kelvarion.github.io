/* Google Play Data Safety scanner: reads pasted dependency files and manifests. No network, no storage. */
(function (root) {
'use strict';
/* The rows carry Google's own names, from the data types table in the Play Console help. */
var ROWS = {
  ids: ['Device or other IDs', 'Device or other IDs'], coarse: ['Location', 'Approximate location'], fine: ['Location', 'Precise location'],
  purchase: ['Financial info', 'Purchase history'], pay: ['Financial info', 'User payment info'],
  inter: ['App activity', 'App interactions'], ugc: ['App activity', 'Other user-generated content'], crash: ['App info and performance', 'Crash logs'], diag: ['App info and performance', 'Diagnostics'],
  perf: ['App info and performance', 'Other app performance data'], uid: ['Personal info', 'User IDs'], email: ['Personal info', 'Email address'], name: ['Personal info', 'Name'], phone: ['Personal info', 'Phone number'],
  photos: ['Photos and videos', 'Photos'], videos: ['Photos and videos', 'Videos'], voice: ['Audio files', 'Voice or sound recordings'], addr: ['Personal info', 'Address'], info: ['Personal info', 'Other info'], actions: ['App activity', 'Other actions'], contacts: ['Contacts', 'Contacts'], calendar: ['Calendar', 'Calendar events'],
  sms: ['Messages', 'SMS or MMS'], health: ['Health and fitness', 'Health info'], fitness: ['Health and fitness', 'Fitness info'], files: ['Files and docs', 'Files and docs'], apps: ['App activity', 'Installed apps'], music: ['Audio files', 'Music files'], audio: ['Audio files', 'Other audio files'],
  anyperson: ['Personal info', 'Any type under Personal info'], anymoney: ['Financial info', 'Any type under Financial info'], anyact: ['App activity', 'Any type under App activity']
};
var ORDER = ['ids', 'coarse', 'fine', 'inter', 'crash', 'diag', 'perf', 'purchase', 'pay', 'anymoney', 'name', 'email', 'phone', 'addr', 'uid', 'info', 'anyperson', 'actions', 'ugc', 'anyact', 'photos', 'videos', 'voice', 'music', 'audio', 'files', 'sms', 'contacts', 'calendar', 'health', 'fitness', 'apps'];
/* d: collected by default, says the maker. m: depends on how you use it. also: what no single row can hold. */
var SDKS = [
  { id: 'admob', name: 'Google Mobile Ads (AdMob)', npm: ['react-native-google-mobile-ads', 'expo-ads-admob', 'react-native-admob', '@react-native-admob/admob'], pub: ['google_mobile_ads', 'firebase_admob'], gradle: /^com\.google\.android\.gms:play-services-ads(-lite|-api)?$|^com\.google\.android\.libraries\.ads\.mobile\.sdk:ads-mobile-sdk$/, cls: /^com\.google\.android\.gms\.ads\.|^com\.google\.android\.libraries\.ads\./,
    d: { ids: 'Advertising ID and app set ID', coarse: 'the IP address, from which a place can be estimated. The Next-Gen SDK also reads the approximate location if the user allows it', inter: 'app launches, taps and video views', diag: 'launch time, hang rate and energy use', crash: 'crash logs' }, m: { uid: 'identifiers of accounts signed in on the device, if there are any' }, shared: 'The maker writes “collects and shares”. Mark every row as shared too.', adid: true, ads: true,
    policy: 'Name Google AdMob, the Advertising ID, and that data is shared for ads.', src: 'https://developers.google.com/admob/android/privacy/play-data-disclosure' },
  { id: 'ga', name: 'Google Analytics for Firebase', npm: ['@react-native-firebase/analytics', 'expo-firebase-analytics'], pub: ['firebase_analytics'], gradle: /^com\.google\.firebase:firebase-analytics(-ktx)?$|^com\.google\.android\.gms:play-services-measurement(-api|-impl|-sdk)?$/, cls: /^com\.google\.android\.gms\.measurement\.AppMeasurement/,
    d: { ids: 'app-instance ID and Advertising ID', coarse: 'a rough place, from the masked IP address', inter: 'screen views and sessions', purchase: 'in-app purchases and subscriptions' }, m: { uid: 'the user ID, if you call setUserId, and signed-in accounts, if Google signals is on' }, adid: true, also: 'Your own events and user properties are sent too. Their rows depend on what you put in them.',
    policy: 'Name Google Analytics for Firebase and say what you measure.', src: 'https://support.google.com/analytics/answer/11582702' },
  { id: 'crashlytics', name: 'Firebase Crashlytics', npm: ['@react-native-firebase/crashlytics'], pub: ['firebase_crashlytics'], gradle: /^com\.google\.firebase:firebase-crashlytics(-ktx|-ndk)?$/, cls: /^com\.google\.firebase\.crashlytics\./,
    d: { crash: 'stack traces and the state of the app at a crash', diag: 'device details at a crash, from the sessions SDK it brings along', ids: 'an installation ID', inter: 'when the app comes to the foreground, for session counts, from the sessions SDK it brings along' }, m: { uid: 'a user ID, if you attach one to the reports' }, brings: 'Firebase installations and Firebase sessions', also: 'Your own keys and logs are sent too. Their rows depend on what you write into them.',
    policy: 'Say that crash reports go to Google (Firebase Crashlytics).', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'fcm', name: 'Firebase Cloud Messaging', npm: ['@react-native-firebase/messaging'], pub: ['firebase_messaging'], gradle: /^com\.google\.firebase:firebase-messaging(-ktx)?$/, cls: /^com\.google\.firebase\.messaging\./,
    d: { ids: 'a Firebase installation ID, from the installations SDK it brings along' }, m: { inter: 'message delivery numbers, if you export them to BigQuery' }, brings: 'Firebase installations and the POST_NOTIFICATIONS permission',
    policy: 'Say that a push token is kept to send notifications, and by whom.', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'fperf', name: 'Firebase Performance Monitoring', npm: ['@react-native-firebase/perf'], pub: ['firebase_performance'], gradle: /^com\.google\.firebase:firebase-perf(-ktx)?$/, cls: /^com\.google\.firebase\.perf\./,
    d: { diag: 'start time, network delay, CPU and memory use', coarse: 'the country, from the IP address', ids: 'a Firebase installation ID', inter: 'when the app comes to the foreground, from the sessions SDK it brings along' }, m: {}, brings: 'Firebase installations, sessions and Remote Config', also: 'Your own trace attributes are sent too. Their rows depend on what you put in them.', policy: 'Say that performance data goes to Google (Firebase).', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'fauth', name: 'Firebase Authentication', npm: ['@react-native-firebase/auth'], pub: ['firebase_auth', 'firebase_ui_auth'], gradle: /^com\.google\.firebase:firebase-auth(-ktx)?$/, cls: /^com\.google\.firebase\.auth\./,
    d: { uid: 'the account it creates for each user' }, m: { email: 'the email address, if people sign in with one', phone: 'the phone number, if people sign in with it', name: 'the display name, if you ask for it', ids: 'the IP address, kept for security, and a Play Integrity or reCAPTCHA token with phone sign-in or bot protection' }, account: true, also: 'Sign-in with another service, such as Facebook, can bring more profile data along.',
    policy: 'Say which sign-in data you keep. The maker also collects the IP address, for security.', src: 'https://firebase.google.com/docs/android/play-data-disclosure' },
  { id: 'revenuecat', name: 'RevenueCat', npm: ['react-native-purchases', 'react-native-purchases-ui'], pub: ['purchases_flutter', 'purchases_ui_flutter'], gradle: /^com\.revenuecat\.purchases:/, cls: /^com\.revenuecat\.purchases\./,
    d: { purchase: 'what each customer bought. The maker says that you must declare this' }, m: { coarse: 'the country, from the IP address. The maker says this “may apply”', inter: 'clicks on paywalls, if you use its paywall screens', ids: 'an advertising ID, if you use an integration that needs one', uid: 'your own user ID, if you log people in with one', name: 'the name, if you set it as a customer attribute', email: 'the email address, if you set it as a customer attribute', phone: 'the phone number, if you set it as a customer attribute' },
    policy: 'Name RevenueCat and purchase history.', src: 'https://www.revenuecat.com/docs/platform-resources/google-platform-resources/google-plays-data-safety' },
  { id: 'sentry', name: 'Sentry', npm: ['@sentry/react-native', 'sentry-expo', '@sentry/capacitor'], pub: ['sentry_flutter', 'sentry'], gradle: /^io\.sentry:sentry(-android.*|-compose.*)?$/, cls: /^io\.sentry\./,
    d: { crash: 'errors and stack traces', diag: 'device details, and traces if you turn them on', ids: 'a random ID for each installation' }, m: { uid: 'the user ID, if you call setUser. The Android SDK can also fill in user details by itself (userInfo)', email: 'the email address, if you call setUser with it', name: 'the user name, if you call setUser with it', coarse: 'the IP address, which Sentry takes from the connection. Declare it if a place is read from it', inter: 'taps and screens before an error, and session replay if you turn it on', files: 'file names and paths, if file tracing is on' }, also: 'Logs, web addresses of requests and attached screenshots are sent too, and can hold any kind of data.',
    policy: 'Say that error reports go to Sentry.', src: 'https://docs.sentry.io/security-legal-pii/security/mobile-privacy/' },
  { id: 'onesignal', name: 'OneSignal', npm: ['react-native-onesignal', 'onesignal-expo-plugin'], pub: ['onesignal_flutter'], gradle: /^com\.onesignal:/, cls: /^com\.onesignal\./,
    d: { inter: 'sessions and clicks on notifications', purchase: 'purchases, if your app has in-app purchases', ids: 'the push token and a Firebase installation ID, from the Firebase Cloud Messaging it brings along' }, m: { fine: 'the position, if your app shares it with OneSignal', coarse: 'the IP address and the country. Its Data Safety page says that it does not collect this row, its list of collected data names both', name: 'the name, if you send it as a tag', email: 'the email address, if you add it', phone: 'the phone number, if you add it', uid: 'your own user ID, if you set one', info: 'other personal details, if you send them as tags', ugc: 'what people write, if you send it as a tag', actions: 'other actions, if you send them as tags or outcomes' }, brings: 'Firebase Cloud Messaging',
    policy: 'Name OneSignal and what you send it, tags included.', src: 'https://documentation.onesignal.com/docs/en/google-play-data-safety-requirements' },
  { id: 'appsflyer', name: 'AppsFlyer', npm: ['react-native-appsflyer'], pub: ['appsflyer_sdk'], gradle: /^com\.appsflyer:/, cls: /^com\.appsflyer\./,
    d: { ids: 'the Advertising ID', coarse: 'the IP address, turned into a region or city', inter: 'app launches', diag: 'launch time or battery level, against fraud', perf: 'other performance data, against fraud' }, m: { purchase: 'purchases, if you measure them', uid: 'a customer user ID, if you set one', email: 'the email address, if you pass it on, hashed or not', phone: 'the phone number, if you pass it on, hashed or not', actions: 'the in-app events that you measure' }, adid: true, ad: true,
    policy: 'Name AppsFlyer, the Advertising ID and advertising measurement.', src: 'https://support.appsflyer.com/hc/en-us/articles/4417197430289' },
  { id: 'adjust', name: 'Adjust', npm: ['react-native-adjust'], pub: ['adjust_sdk'], gradle: /^com\.adjust\.sdk:/, cls: /^com\.adjust\.sdk\./,
    d: { ids: 'the Advertising ID, or the Android ID in its place', inter: 'sessions and app launches' }, m: { purchase: 'purchases, if you use purchase verification', email: 'the email address, if you pass it on in your own parameters, hashed or not', uid: 'a user ID, if you pass one on in your own parameters' }, also: 'Adjust says that any personal data in your own parameters counts, hashed data too.', adid: true, ad: true,
    policy: 'Name Adjust, the Advertising ID and advertising measurement.', src: 'https://help.adjust.com/en/article/google-play-data-safety' },
  { id: 'amplitude', name: 'Amplitude', npm: ['@amplitude/analytics-react-native', '@amplitude/react-native', '@amplitude/unified'], pub: ['amplitude_flutter'], gradle: /^com\.amplitude:/, cls: /^com\.amplitude\./,
    d: { inter: 'the events that you send', ids: 'a device ID, and the Advertising ID and app set ID if the app can read them', coarse: 'the IP address, which gives a city and a country' }, m: { fine: 'the position, if you switch locationListening on', uid: 'the user ID, if you set one', email: 'the email address, if you send it or use it as the user ID', diag: 'diagnostic data about the SDK itself, on unless you switch enableDiagnostics off' }, also: 'Your own event and user properties are sent too. Their rows depend on what you put in them.',
    policy: 'Name Amplitude and say what you measure.', src: 'https://github.com/amplitude/Amplitude-Kotlin/blob/main/android/src/main/java/com/amplitude/android/TrackingOptions.kt', srcNote: 'its source code' },
  { id: 'mixpanel', name: 'Mixpanel', npm: ['mixpanel-react-native'], pub: ['mixpanel_flutter'], gradle: /^com\.mixpanel\.android:/, cls: /^com\.mixpanel\.android\./,
    d: { inter: 'the events that you send', ids: 'a device ID', coarse: 'the IP address, which gives a city. You can switch this off' }, m: { uid: 'the user ID, if you call identify', name: 'the name, if you set it in a profile', email: 'the email address, if you set it in a profile' }, also: 'Your own event and profile properties are sent too. Their rows depend on what you put in them.',
    policy: 'Name Mixpanel and say what you measure.', src: 'https://docs.mixpanel.com/docs/tracking-methods/sdks/android' },
  { id: 'meta', name: 'Meta (Facebook) SDK', npm: ['react-native-fbsdk-next', 'react-native-fbsdk', 'expo-facebook', 'react-native-fbads'], adsIf: /audience-?_?network|fbads|^com\.facebook\.ads\./i, pub: ['facebook_audience_network', 'facebook_app_events', 'flutter_facebook_auth', 'flutter_facebook_app_events'], gradle: /^com\.facebook\.android:(facebook-|audience-network)/, cls: /^com\.facebook\.(FacebookActivity|FacebookContentProvider|CustomTab|internal\.FacebookInitProvider|ads\.)/,
    d: { inter: 'installs and app launches, logged by itself', purchase: 'purchases through Google Play, logged by itself', ids: 'the Advertising ID, unless you switch it off' }, m: { email: 'the email address, if people log in with Facebook', name: 'the name, if people log in with Facebook', uid: 'the Facebook user ID, if people log in with Facebook', crash: 'reports about crashes and freezes of the SDK itself. Meta says that they hold no user data' }, also: 'We found no Data Safety page of Meta that we could read, so more rows are possible.', shared: 'Meta uses these events for ads as well, so check “Shared” for each row.', adid: true, ad: true,
    policy: 'Name Meta, the Advertising ID and that events are used for ads.', src: 'https://developers.facebook.com/docs/app-events/getting-started-app-events-android' },
  { id: 'stripe', name: 'Stripe', npm: ['@stripe/stripe-react-native'], pub: ['flutter_stripe', 'stripe_android'], gradle: /^com\.stripe:(stripe|financial|identity|payment|paymentsheet|connect|crypto)/, cls: /^com\.stripe\.android\./,
    d: { inter: 'how people use the payment screen, for analytics and against fraud', ids: 'details of the device, used against fraud. On by default, and you can switch it off' }, m: { email: 'the email address, if the payment form asks for it', name: 'the name, if the payment form asks for it', phone: 'the phone number, if the payment form asks for it', addr: 'the billing or delivery address, if the payment form asks for it', pay: 'card data. Google makes an exception if the payment service takes it straight from the user under its own terms', purchase: 'purchases, if your app or server keeps them' },
    policy: 'Name Stripe as the payment service, and what you keep yourself.', also: 'We could not read Stripe’s own privacy page for this SDK (support.stripe.com), so the rows for name, phone, address and purchases are our reading.', src: 'https://docs.stripe.com/disputes/prevention/advanced-fraud-detection' },
  { id: 'exponotif', name: 'Expo Notifications', npm: ['expo-notifications'], pub: [], cls: /^expo\.modules\.notifications\./,
    d: { ids: 'a Firebase installation ID, from the Firebase Cloud Messaging it brings along. Expo also stores the push token if you use its push service' }, m: {}, brings: 'Firebase Cloud Messaging and the POST_NOTIFICATIONS permission',
    policy: 'Say that a push token is kept to send notifications, and by whom.', src: 'https://expo.dev/privacy-explained' },
  { id: 'expoupdates', name: 'Expo Updates', npm: ['expo-updates'], pub: [], cls: /^expo\.modules\.updates\./,
    d: {}, m: { ids: 'a random token for each installation, sent when the app asks for an update. Expo says that it does not identify the user' }, policy: 'Mention it if you declare the row.', src: 'https://expo.dev/privacy-explained' },
  { id: 'gsignin', name: 'Google Sign-In', npm: ['@react-native-google-signin/google-signin', 'expo-google-sign-in', '@codetrix-studio/capacitor-google-auth'], pub: ['google_sign_in'], gradle: /^com\.google\.android\.gms:play-services-auth$|^com\.google\.android\.libraries\.identity\.googleid:/, cls: /^com\.google\.android\.gms\.auth\.api\.signin\./,
    d: {}, m: { name: 'the name, if it goes to your server', email: 'the email address, if it goes to your server', uid: 'the Google account ID, if it goes to your server' }, account: true, own: 'Google has no Data Safety page for this SDK, so these rows are our reading.',
    policy: 'Say which profile fields you keep.', src: 'https://support.google.com/googleplay/android-developer/answer/10787469' },
  { id: 'backend', name: 'Supabase or Firebase database', npm: ['@supabase/supabase-js', '@react-native-firebase/firestore', '@react-native-firebase/database', '@react-native-firebase/storage'], pub: ['supabase_flutter', 'supabase', 'cloud_firestore', 'firebase_database', 'firebase_storage'], gradle: /^com\.google\.firebase:firebase-(firestore|database|storage)(-ktx)?$|^io\.github\.jan-tennert\.supabase:/, cls: /^com\.google\.firebase\.(firestore|database|storage)\./,
    d: {}, m: { ugc: 'whatever people type or upload', photos: 'photos, if people upload them', videos: 'videos, if people upload them', files: 'files, if people upload them', name: 'the name, if you store it', phone: 'the phone number, if you store it or use it for sign-in', email: 'the email address, if people have accounts', uid: 'the account, if people have one' }, account: true, own: 'This is your own data, so no maker can list the rows. Go through your tables. The Firebase Realtime Database also collects the IP address.',
    policy: 'List what you store, and for how long.', src: 'https://support.google.com/googleplay/android-developer/answer/10787469' }
];
var ADLIB = { npm: ['expo-tracking-transparency'], pub: ['advertising_id'], gradle: /^com\.google\.android\.gms:play-services-ads-identifier$/ };
/* Permissions that these packages add on Android, read from the published packages. 1: only through their config plugin. A last number: the highest Android API level it is asked for. */
var ADDS = { 'expo-location': [['ACCESS_COARSE_LOCATION'], ['ACCESS_FINE_LOCATION']], 'expo-camera': [['CAMERA'], ['RECORD_AUDIO', 1]], 'expo-image-picker': [['CAMERA'], ['READ_EXTERNAL_STORAGE', 0, 32], ['WRITE_EXTERNAL_STORAGE', 0, 32], ['RECORD_AUDIO', 1]], 'expo-contacts': [['READ_CONTACTS', 1], ['WRITE_CONTACTS', 1]], 'expo-calendar': [['READ_CALENDAR', 1], ['WRITE_CALENDAR', 1]] };
var AD = 'com.google.android.gms.permission.AD_ID';
var PERMS = {};
PERMS[AD] = { rows: { ids: 'the app can read the Advertising ID' }, text: 'The app can read the Advertising ID. Say yes in the separate Advertising ID declaration on the App content page. Or take the permission out and say no.', fix: '<uses-permission\n    android:name="com.google.android.gms.permission.AD_ID"\n    tools:node="remove" />' };
/* rows: every data type that Google and Android tie to the permission, each with its condition. Never only the narrower one.
   Sources, read on 2026-12-28: support.google.com/googleplay/android-developer/answer/10787469, developer.android.com/privacy-and-security/declare-data-use,
   developer.android.com/reference/android/Manifest.permission and the pages named in the result file of order webhub-73. */
var IN_VIDEO = 'the place stored inside a video. Android needs no other permission for it';
var SHARED = { photos: 'photos from the shared storage, if they leave the phone', videos: 'videos from the shared storage, if they leave the phone', voice: 'voice or sound recordings from the shared storage, if they leave the phone', music: 'music files from the shared storage, if they leave the phone', audio: 'other audio files from the shared storage, if they leave the phone', files: 'files and docs, or their names, if they leave the phone' };
function shared(where) { var o = {}; Object.keys(SHARED).forEach(function (k) { o[k] = SHARED[k]; }); o.fine = where; return o; }
var OLD_STORE = 'the place stored inside photos and videos, if it leaves the phone. For photos on Android 10 and later, only without scoped storage or with ACCESS_MEDIA_LOCATION';
var FINE = { fine: 'if the position leaves the phone and the user granted the precise one', coarse: 'if the user grants only the approximate position (possible since Android 12) and it leaves the phone' }, COARSE = { coarse: 'if the position leaves the phone' };
PERMS.ACCESS_FINE_LOCATION = { rows: FINE, text: 'Declare precise location if the position leaves the phone. Since Android 12 the user can grant only the approximate one: declare that too. From January 27, 2027, Google also wants a declaration in Play Console for this permission from apps that target Android 17.' };
PERMS.ACCESS_COARSE_LOCATION = { rows: COARSE, text: 'Declare approximate location if the position leaves the phone.' };
PERMS.ACCESS_BACKGROUND_LOCATION = { rows: function (has) {
  var c = { fine: 'if the app has the precise location in use and it leaves the phone', coarse: 'if the app has only the approximate location in use and it leaves the phone' };
  return has('ACCESS_FINE_LOCATION') || !has('ACCESS_COARSE_LOCATION') ? c : { coarse: c.coarse };
}, text: function (has) {
  return (has('ACCESS_FINE_LOCATION') ? 'It is as exact as the location that the user grants while the app is open: precise or approximate.' : has('ACCESS_COARSE_LOCATION') ? 'It is as exact as the location that the user grants while the app is open. This paste asks only for the approximate one. If your merged manifest also has ACCESS_FINE_LOCATION, declare precise location too.' : 'It gives no location by itself. The type follows the permission that must stand beside it: ACCESS_COARSE_LOCATION for approximate, ACCESS_FINE_LOCATION for precise. Neither is in this paste, so look in your merged manifest.') + ' Google asks for a separate declaration with a video before it lets an app use the location in the background.';
} };
PERMS.CAMERA = { rows: { photos: 'photos that the app takes, if they leave the phone', videos: 'videos that the app takes, if they leave the phone' }, text: 'Declare photos or videos if they are uploaded. A picture that stays on the phone does not count.' };
PERMS.READ_CONTACTS = { rows: { contacts: 'if any of them leave the phone' }, text: 'Declare contacts if any of them leave the phone, also for “find your friends”. This permission can also show the names of accounts on the phone: if you send those, declare User IDs, and Email address if they are email addresses. From January 27, 2027, Google lets only apps that need all contacts at their core ask for it.' };
PERMS.RECORD_AUDIO = { rows: { voice: 'if audio leaves the phone' }, text: 'Declare voice or sound recordings if audio is sent anywhere, for example to turn speech into text.' };
PERMS.READ_CALENDAR = { rows: { calendar: 'if any events leave the phone' }, text: 'Declare calendar events if they leave the phone.' };
PERMS.READ_MEDIA_IMAGES = { rows: { photos: 'if they leave the phone' }, text: 'Declare photos if they are uploaded. Google also has a separate declaration for broad access to photos and videos.' };
PERMS.READ_MEDIA_VIDEO = { rows: { videos: 'if they leave the phone', fine: IN_VIDEO + '. Only if you read or send it' }, text: 'Declare videos if they are uploaded. A video can hold the place where it was recorded: declare precise location if that leaves the phone. Google also has a separate declaration for broad access to photos and videos.' };
PERMS.POST_NOTIFICATIONS = { rows: {}, text: 'This permission has no row of its own. The push token behind it does: see Device or other IDs.' };
var SMS = 'Restricted by Google. Only the default SMS or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Declare SMS or MMS if any message leaves the phone.', WHO = 'who the user writes with, if it leaves the phone';
PERMS.READ_SMS = { rows: { sms: 'if any message leaves the phone', contacts: WHO, phone: 'the phone’s own number, which this permission also opens, if it leaves the phone' }, text: SMS + ' It also opens the phone’s own number.', restricted: true };
['RECEIVE_SMS', 'RECEIVE_MMS', 'RECEIVE_WAP_PUSH', 'SEND_SMS'].forEach(function (p) { PERMS[p] = { rows: { sms: 'if any message leaves the phone', contacts: WHO }, text: SMS, restricted: true }; });
PERMS.WRITE_SMS = { rows: { sms: 'if any message leaves the phone' }, text: SMS, restricted: true };
var CALLS = 'Restricted by Google. Only the default Phone or Assistant app and a few approved uses may ask for it, with a declaration in Play Console. Every other app has to take it out of the manifest. Google counts call history under Contacts: declare it if any of it leaves the phone.';
['READ_CALL_LOG', 'WRITE_CALL_LOG'].forEach(function (p) { PERMS[p] = { rows: { contacts: 'the call history, if any of it leaves the phone', phone: 'the user’s phone number, if the app reads it and it leaves the phone' }, text: CALLS + ' Android also lists this permission as a way to the user’s phone number.' + (p === 'WRITE_CALL_LOG' ? ' It lets the app read the call log too.' : ''), restricted: true }; });
PERMS.PROCESS_OUTGOING_CALLS = { rows: { contacts: 'the numbers that the user calls, if any leave the phone' }, text: CALLS, restricted: true };
['BODY_SENSORS', 'BODY_SENSORS_BACKGROUND'].forEach(function (p) { PERMS[p] = { rows: { health: 'readings such as heart rate, if they leave the phone', fitness: 'readings during exercise, if they leave the phone' }, text: 'Google reviews every app that asks for body sensors. Declare health info or fitness info if any reading leaves the phone.' }; });
var FIT = /^(STEPS|DISTANCE|EXERCISE|EXERCISE_ROUTES?|PLANNED_EXERCISE|SPEED|POWER|ELEVATION_GAINED|FLOORS_CLIMBED|WHEELCHAIR_PUSHES|(ACTIVE|TOTAL)_CALORIES_BURNED|ACTIVITY_INTENSITY)$/, ILL = /^(SYMPTOM_\w+|MEDICAL_DATA\w*|BLOOD_\w+|(BASAL_)?BODY_TEMPERATURE|SKIN_TEMPERATURE|OXYGEN_SATURATION|RESPIRATORY_RATE|MENSTRU\w+|INTERMENSTRUAL_BLEEDING|OVULATION_TEST|CERVICAL_MUCUS|SEXUAL_ACTIVITY|ALCOHOL_CONSUMPTION|DEVICE_UDI)$/;
PERMS['health.*'] = { rows: function (has, list) {
  var o = {}, own = 'from the user’s medical record, if it leaves the phone';
  list.forEach(function (p) {
    var k = p.replace(/^health\.(READ|WRITE)_/, '');
    if (!ILL.test(k)) o.fitness = 'if any of it leaves the phone';
    if (!FIT.test(k)) o.health = 'if any of it leaves the phone';
    if (/^EXERCISE_ROUTES?$/.test(k)) o.fine = 'the route of a workout, if it leaves the phone';
    if (k === 'MEDICAL_DATA' || k === 'MEDICAL_DATA_PERSONAL_DETAILS') { o.name = 'the name ' + own; o.addr = 'the address ' + own; o.phone = 'the phone number ' + own; o.email = 'the email address ' + own; o.info = 'the date of birth and similar ' + own; }
    if (k === 'DEVICE_UDI') o.ids = 'the ID of a medical device, if it leaves the phone';
  });
  return o;
}, text: 'Google reviews every app that asks for health data, and has a declaration for it in Play Console. Steps, distance and workouts are fitness info. Symptoms and medical records are health info. For readings that can be either, such as heart rate, weight or sleep, go by what your app uses them for.' };
PERMS.ACTIVITY_RECOGNITION = { rows: { fitness: 'if steps or activities leave the phone' }, text: 'Declare fitness info if steps or activities leave the phone.' };
PERMS.QUERY_ALL_PACKAGES = { rows: { apps: 'if the list leaves the phone' }, text: 'Restricted by Google to apps that must know every other app on the phone, with a declaration in Play Console. Declare installed apps if the list leaves the phone.', restricted: true };
PERMS.MANAGE_EXTERNAL_STORAGE = { rows: shared('the place stored inside photos and videos, if it leaves the phone'), text: 'Restricted by Google to apps that cannot work without access to all files, with a declaration in Play Console. It opens photos, videos, recordings, music and documents. Declare each kind that leaves the phone.', restricted: true };
PERMS.REQUEST_INSTALL_PACKAGES = { rows: {}, text: 'Restricted by Google to apps whose main purpose includes sending, receiving or installing app packages. It has no row of its own.', restricted: true };
PERMS.USE_EXACT_ALARM = { rows: {}, text: 'Restricted by Google to apps that need exact timing at their core, such as an alarm or a calendar, with a declaration in Play Console. It has no row of its own.', restricted: true };
PERMS.USE_FULL_SCREEN_INTENT = { rows: {}, text: 'From Android 14 on, only alarm and calling apps get this by themselves, and Google has a declaration for it. It has no row of its own.' };
PERMS.READ_PHONE_NUMBERS = { rows: { phone: 'if it leaves the phone', contacts: 'numbers of other people, if the app reads them and they leave the phone' }, text: 'Declare the phone number if it leaves the phone. Android also lists this permission under Contacts.' };
PERMS.READ_PHONE_STATE = { rows: { phone: 'the phone’s own number, for apps that target Android 10 or lower, if it leaves the phone', ids: 'the IMEI or the number of the SIM card, on Android 9 and lower, if it leaves the phone', contacts: 'numbers of calls, together with READ_CALL_LOG, if they leave the phone' }, text: 'What it opens depends on the Android version. On older ones it gives the phone number and device IDs such as the IMEI. Android also lists it under Contacts. Declare each of them that the app sends.' };
PERMS.GET_ACCOUNTS = { rows: { uid: 'the account names, if any leave the phone. Google counts an account name as a user ID', email: 'if an account name is an email address, as it often is', name: 'if an account name is the user’s own name or nickname', phone: 'if an account name is a phone number' }, text: 'Opens the list of accounts on the phone. Declare User IDs if account names leave the phone, and also what those names are: mostly email addresses, sometimes a name or a phone number.' };
PERMS.WRITE_CONTACTS = { rows: { contacts: 'if any of them leave the phone' }, text: 'Declare contacts if any of them leave the phone.' };
PERMS.WRITE_CALENDAR = { rows: { calendar: 'if any events leave the phone' }, text: 'Declare calendar events if they leave the phone.' };
PERMS.READ_EXTERNAL_STORAGE = { rows: shared(OLD_STORE), text: 'Opens the shared storage on Android 12 and lower. From Android 13 on it has no effect. Declare each kind that the app sends from there: photos, videos, recordings, music or documents.' };
PERMS.WRITE_EXTERNAL_STORAGE = { rows: shared(OLD_STORE), text: 'Opens the shared storage on older Android versions. It has no effect for apps that target Android 11 or later. Declare each kind that the app sends from there: photos, videos, recordings, music or documents.' };
PERMS.READ_MEDIA_VISUAL_USER_SELECTED = { rows: { photos: 'the photos that the user picked, if they leave the phone', videos: 'the videos that the user picked, if they leave the phone', fine: IN_VIDEO + '. Only if you read or send it' }, text: 'Declare photos or videos if the ones that the user picked are uploaded. A video can hold the place where it was recorded.' };
PERMS.READ_MEDIA_AUDIO = { rows: { voice: 'recordings, if they leave the phone', music: 'music files, if they leave the phone', audio: 'other audio files, if they leave the phone' }, text: 'Opens every audio file on the phone: recordings, music and the rest. Declare each kind that is uploaded.' };
PERMS.ACCESS_MEDIA_LOCATION = { rows: { fine: 'the place stored inside a photo, if it leaves the phone' }, text: 'Lets the app read where a photo was taken. Declare precise location if that leaves the phone. If you send only the town, declare approximate location.' };

/* Android's list of permissions for each type (developer.android.com/privacy-and-security/declare-data-use, read on 2026-12-28) names these too.
   Where it ties one to a category and not to one data type, the rows are every type of that category, or one row that says "any type". */
['CALL_PHONE', 'ANSWER_PHONE_CALLS', 'ACCEPT_HANDOVER', 'com.android.voicemail.permission.ADD_VOICEMAIL'].forEach(function (p) { PERMS[p] = { rows: { contacts: 'contact details or call history, if your app or an SDK sends them off the phone' }, text: 'Android’s list of permissions for the form puts this one under Contacts. The permission alone sends nothing: declare contacts if contact details or call history leave the phone.' }; });
PERMS.BATTERY_STATS = { rows: { crash: 'if crash logs leave the phone', diag: 'if battery or performance figures of your app leave the phone', perf: 'if other performance figures leave the phone' }, text: 'Android’s list puts this one under App info and performance and names no single type. Declare each type of that category that your app sends.' };
PERMS.CAPTURE_AUDIO_OUTPUT = { rows: { voice: 'recordings of sound, if they leave the phone', music: 'captured music, if it leaves the phone', audio: 'other captured audio, if it leaves the phone' }, text: 'Android’s list puts this one under Audio files. Its reference says that it is not for use by third-party apps. Declare each kind of audio that your app sends.' };
PERMS.READ_PRIVILEGED_PHONE_STATE = { rows: { ids: 'device IDs such as the IMEI, if they leave the phone' }, text: 'Android’s list puts this one under Device or other IDs. Declare them if they leave the phone.' };
PERMS.BIND_AUTOFILL_SERVICE = { rows: { anyperson: 'what the autofill service reads or saves, if it leaves the phone. Google names the category and no single type', anymoney: 'what the autofill service reads or saves, if your app uses the autofill framework for it and it leaves the phone' }, text: 'An autofill service sees what people type. Android’s list ties it to Personal info and to Financial info. Declare each type that your service sends.' };
PERMS.BIND_ACCESSIBILITY_SERVICE = { rows: { anyact: 'what the service sees of other apps and what the user does, if it leaves the phone. Google names the category and no single type' }, text: 'Android’s list puts binding to a system service such as AccessibilityService under App activity. An accessibility service can see far more than activity: go through every data type. Google also has a declaration for it in Play Console.' };
PERMS.BIND_TEXT_SERVICE = { rows: { anyact: 'what the text service receives, if it leaves the phone. Google names the category and no single type' }, text: 'Android’s list puts binding to a system service such as TextService under App activity. Declare each type that your service sends.' };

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
/* The place of the bracket that closes the one at i, or -1 if it never closes. */
function braces(s, i) { var d = 0, q = false; for (; i < s.length; i++) { if (q && s[i] === '\\') { i++; continue; } if (s[i] === '"') q = !q; if (q) continue; if (s[i] === '{') d++; else if (s[i] === '}' && --d === 0) return i; } return -1; }

/* Reads the manifest part tag by tag, up to its end. Whatever is no manifest comes back in rest. err: why the end was not reached. */
var LIMIT = 2000000, ANDROID = 'http://schemas.android.com/apk/res/android', TOOLS = 'http://schemas.android.com/tools';
var ANY = /<\/?(?:manifest|uses-permission[\w-]*|application)(?![\w-])/, START = /<(?:!--|\?xml\b|\/?(?:manifest|application|uses-[\w-]+|permission[\w-]*|queries|activity[\w-]*|service|receiver|provider|meta-data|intent-filter|supports-[\w-]+|compatible-screens|instrumentation)(?![\w-]))/y;
function entity(s) { return s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos));/gi, function (a, d, h, n) { return n ? { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[n.toLowerCase()] : String.fromCharCode(d ? +d : parseInt(h, 16)); }); }
function manifest(s) {
  var r = { hit: false, root: false, tags: [], cls: [], err: '', stray: false, rest: '' }, open = [], ns = {}, i = 0, j, e, m, t;
  if (!ANY.test(s)) { r.rest = s; return r; }
  var OPEN = /<([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>/y, CLOSE = /<\/([\w:.-]+)\s*>/y;
  function at(re) { re.lastIndex = j; return re.exec(s); }
  while (i < s.length && !r.err) {
    j = s.indexOf('<', i); if (j < 0) j = s.length;
    t = s.slice(i, j); if (!open.length) r.rest += t; else if (/\S/.test(t)) r.stray = true;
    if (j === s.length) break;
    if (!open.length && !at(START)) { r.rest += '<'; i = j + 1; continue; }
    r.hit = true; r.rest += '\n';
    if (s.substr(j, 4) === '<!--') { e = s.indexOf('-->', j + 4); if (e < 0) r.err = 'a comment starts with <!-- and never ends'; i = e + 3; }
    else if (s.substr(j, 9) === '<![CDATA[') { e = s.indexOf(']]>', j); if (e < 0) r.err = 'a CDATA part never ends'; i = e + 3; }
    else if (s[j + 1] === '?' || s[j + 1] === '!') { e = s.indexOf('>', j); if (e < 0) r.err = 'a line that starts with <' + s[j + 1] + ' never ends'; i = e + 1; }
    else if (s[j + 1] === '/') {
      m = at(CLOSE); t = open.pop();
      if (!m) r.err = 'the closing tag ' + piece() + ' is cut off'; else if (!t) r.err = '</' + m[1] + '> closes something that does not start in this text, so the first part is missing'; else if (t !== m[1]) r.err = '<' + t + '> is still open where </' + m[1] + '> stands';
      if (m) i = j + m[0].length;
    } else {
      m = at(OPEN); if (!m) { r.err = 'the tag ' + piece() + ' is not closed, or it has a quote or a sign that does not belong there'; break; }
      tag(m[1], m[2]); if (!m[3]) open.push(m[1]); i = j + m[0].length;
    }
  }
  if (!r.err && open.length) r.err = 'the text ends before </' + open[0] + '>';
  return r;
  function piece() { return s.slice(j, j + 60).split('\n')[0].trim(); }
  function tag(name, attrs) {
    var a = {}, x, re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    while ((x = re.exec(attrs))) a[x[1]] = entity(x[2] === undefined ? x[3] : x[2]).trim();
    Object.keys(a).forEach(function (k) { if (/^xmlns:/.test(k)) ns[k.slice(6)] = a[k]; });
    function get(uri, usual, key) { var v; Object.keys(a).forEach(function (k) { var p = k.split(':'); if (p[1] === key && (ns[p[0]] || (p[0] === usual ? uri : '')) === uri) v = a[k]; }); return v; }
    if (name === 'manifest') r.root = true;
    if (/^uses-permission(-|$)/.test(name)) r.tags.push({ name: get(ANDROID, 'android', 'name'), min: /-(sdk-)?(23|m)$/i.test(name) ? '23' : get(ANDROID, 'android', 'minSdkVersion'), how: /-/.test(name.slice(5).replace('permission', '')) ? name : 'minSdkVersion', max: get(ANDROID, 'android', 'maxSdkVersion'), node: get(TOOLS, 'tools', 'node'), only: get(TOOLS, 'tools', 'selector') });
    if (/^(activity|service|receiver|provider|meta-data)$/.test(name) && (x = get(ANDROID, 'android', 'name'))) x.split(':').forEach(function (c) { add(r.cls, c); });
    // a permission can also stand on a component, which then needs no <uses-permission> line. <permission> only declares one.
    if (/^(application|activity|activity-alias|service|receiver|provider|path-permission)$/.test(name)) ['permission', 'readPermission', 'writePermission'].forEach(function (k) { var v = get(ANDROID, 'android', k); if (v) r.tags.push({ name: v, on: name, node: get(TOOLS, 'tools', 'node') }); });
  }
}
function read(text) {
  var full = String(text || ''), r = { npm: [], pub: [], gradle: [], perms: {}, removed: {}, cls: [], kinds: [], catalog: false, plugins: [], broken: '', notes: [] }, m, re, i, raw, s, x;
  if (full.length > LIMIT) { r.broken = 'This text is longer than the 2 million characters that this tool reads, so we show no result. Paste one file at a time.'; return r; }
  /* AndroidManifest.xml */
  x = manifest(full);
  if (x.err) { r.broken = 'We could not read this manifest to its end: ' + x.err + '. A part that is missing can hold more permissions, so we show no result. Paste the whole file, from its first line to </manifest>.'; return r; }
  if ((full.match(/<uses-permission/gi) || []).some(function (t) { return t !== t.toLowerCase(); })) r.notes.push('A permission tag in this paste is written with capital letters. This tool did not read that line.');
  if (x.root || x.tags.length) {
    kind('AndroidManifest.xml'); r.cls = x.cls;
    x.tags.forEach(function (t) {
      // a component that the merge takes out asks for nothing, and takes no permission out either
      if (t.on) { if (!/^remove/.test(t.node || '') && t.name) ask(t.name, 'AndroidManifest.xml, on the ' + t.on + ' tag', t); return; }
      if (/^removeAll$/.test(t.node)) { r.notes.push('A line in your manifest says <code>tools:node="removeAll"</code>. We did not take any permission out for it. Your merged manifest shows what is left.'); return; }
      if (!t.name) { r.notes.push('A permission line in your manifest has no <code>android:name</code> that we can read. Look it up yourself.'); return; }
      if (t.node === 'remove') { if (t.only) r.notes.push('The manifest takes <code>' + esc(short(t.name)) + '</code> out of one library only (<code>tools:selector</code>). Another library can still ask for it.'); else r.removed[short(t.name)] = 'AndroidManifest.xml'; return; }
      ask(t.name, 'AndroidManifest.xml', t);
    });
    if (!x.root) r.notes.push('These are single lines from a manifest, not the whole file. Other lines can ask for more.');
    if (x.stray) r.notes.push('There is text between the tags of this manifest that does not belong there. We skipped it. If you left lines out, paste them too.');
  }
  raw = x.rest; s = strip(raw);
  /* package.json, whole or in part */
  if (/^\s*\{/.test(s) && braces(s, s.indexOf('{')) < 0) cut();
  re = /"(dependencies|optionalDependencies|peerDependencies)"\s*:\s*\{/g;
  while ((m = re.exec(s))) { i = s.indexOf('{', m.index); var end = braces(s, i); if (end < 0) { cut(); break; } var b = s.slice(i + 1, end), k, kr = /"((?:@[\w.-]+\/)?[\w.-]+)"\s*:\s*"[^"]*"/g; while ((k = kr.exec(b))) add(r.npm, k[1]); kind('package.json'); }
  if (/"dependencies"\s*:\s*\{\s*\}/.test(s)) kind('package.json');
  /* Expo app.json */
  if (/"(?:blockedP|p)ermissions"\s*:\s*\[[^\]]*$/.test(s)) cut();
  if (r.broken) return r;
  re = /"blockedPermissions"\s*:\s*\[([^\]]*)\]/g; while ((m = re.exec(s))) names(m[1]).forEach(function (p) { r.removed[short(p)] = r.removed[short(p)] || 'app.json'; });
  re = /"permissions"\s*:\s*\[([^\]]*)\]/g; while ((m = re.exec(s))) { names(m[1]).forEach(function (p) { ask(p, 'app.json', {}); }); kind('app.json'); }
  /* pubspec.yaml */
  if (/^dependencies:\s*$/m.test(raw)) {
    kind('pubspec.yaml'); var on = false, ind = null;
    raw.split(/\r?\n/).forEach(function (l) { l = l.replace(/(^|\s)#.*$/, ''); var x; if (/^\S/.test(l)) { on = /^(dependencies|dependency_overrides):\s*$/.test(l) && !/overrides/.test(l); ind = null; return; } if (on && (x = /^(\s+)([a-z_][a-z0-9_]*)\s*:/.exec(l))) { if (ind === null) ind = x[1].length; if (x[1].length === ind) add(r.pub, x[2]); } });
  }
  /* Gradle files, version catalogs and the output of "gradlew dependencies" */
  s.split(/\r?\n/).forEach(function (l) {
    if (/^\s*(test|androidTest|debug|lint|ksp|kapt|annotationProcessor|coreLibraryDesugaring|classpath)\w*\s*[ (]/.test(l) && !/^\s*[+|\\]/.test(l)) return;
    var x, g = /(?:^|["'\s(])([a-zA-Z][\w-]*(?:\.[\w-]+)+):([A-Za-z][\w.-]*)(?=[:"'\s)]|$)/g; while ((x = g.exec(l))) add(r.gradle, x[1] + ':' + x[2]);
    if ((x = /group\s*[:=]\s*["']([\w.-]+)["']\s*,\s*name\s*[:=]\s*["']([\w.-]+)["']/.exec(l))) add(r.gradle, x[1] + ':' + x[2]);
    if (/^\s*(implementation|api|runtimeOnly|compileOnly)\s*\(?\s*(platform\s*\(\s*)?libs\./.test(l)) r.catalog = true;
    if (/^\s*(implementation|api|runtimeOnly)\b/.test(l) || /^\s*(plugins|dependencies|android)\s*\{/.test(l)) kind('build.gradle');
  });
  if (r.gradle.length && r.kinds.indexOf('build.gradle') < 0) kind('Gradle dependency list');
  if (r.kinds.indexOf('build.gradle') >= 0 && r.kinds.indexOf('package.json') < 0) { m = s.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, ''); if (m.split('{').length > m.split('}').length) r.notes.push('A bracket <code>{</code> in your Gradle file never closes, so the end may be missing. Paste the whole file.'); }
  /* a plain list of permissions, or the output of "aapt dump permissions" */
  if (r.kinds.indexOf('app.json') < 0) raw.split(/\r?\n/).forEach(function (l) {
    var f = l.match(/\b[A-Za-z][\w]*(?:\.\w+)*\.permission\.(?:health\.)?\w+/g); if (!f || (r.kinds.length && r.kinds[0] !== 'permission list' && !/^\s*(uses-permission[\w-]*:\s*(name=)?)?['"]?[\w.]+['"]?(\s+\w+SdkVersion=['"]?\d+['"]?)*\s*$/.test(l))) return;
    var hi = /maxSdkVersion=['"]?(\d+)/.exec(l), lo = /minSdkVersion=['"]?(\d+)/.exec(l); kind('permission list');
    f.forEach(function (p) { ask(p, 'the text', { max: hi && hi[1], min: /uses-permission-sdk-23/.test(l) ? '23' : lo && lo[1], how: lo ? 'minSdkVersion' : 'uses-permission-sdk-23' }); });
  });
  return r;
  function kind(k) { if (r.kinds.indexOf(k) < 0) r.kinds.push(k); }
  function cut() { r.broken = 'We could not read this file to its end: a bracket in it never closes. A part that is missing can hold more, so we show no result. Paste the whole file.'; }
  function ask(p, where, t) { p = short(p); var q = r.perms[p] = r.perms[p] || { where: [], bounds: [] }; add(q.where, where); q.bounds.push(bound(t)); }
}
/* An SDK bound in words. Empty: every Android version. */
var VERSIONS = { 14: '4.0', 15: '4.0.3', 16: '4.1', 17: '4.2', 18: '4.3', 19: '4.4', 20: '4.4W', 21: '5.0', 22: '5.1', 23: '6', 24: '7.0', 25: '7.1', 26: '8.0', 27: '8.1', 28: '9', 29: '10', 30: '11', 31: '12', 32: '12L', 33: '13', 34: '14', 35: '15', 36: '16', 37: '17' };
function level(n) { return VERSIONS[n] ? 'Android ' + VERSIONS[n] : 'API level ' + n; }
function bound(t) {
  var lo = t.min, hi = t.max, a = [];
  if (lo && !/^\d+$/.test(lo) || hi && !/^\d+$/.test(hi)) return 'with a version limit that we cannot read (' + (lo || hi) + ')';
  if (lo && +lo > 1) a.push('only from ' + level(+lo) + ' on (' + (t.how === 'minSdkVersion' ? 'minSdkVersion ' + lo : t.how) + ')');
  if (hi) a.push((a.length ? 'and ' : 'only ') + 'up to ' + level(+hi) + ' (maxSdkVersion ' + hi + ')');
  return a.join(' ');
}
function add(a, v) { if (a.indexOf(v) < 0) a.push(v); }
function names(s) { return (s.match(/"([^"]+)"/g) || []).map(function (x) { return x.slice(1, -1); }); }
function short(p) { return p.replace(/^android\.permission\./, ''); }

function scan(text) {
  var r = read(text), out = { kinds: r.kinds, sdks: [], perms: [], rows: [], other: [], otherPerms: [], catalog: r.catalog, ads: false, account: false, warnings: r.notes.slice(), broken: r.broken }, known = {}, rows = {};
  if (r.broken) { out.kinds = []; out.warnings = []; out.total = 0; out.empty = true; return out; }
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
  /* Permissions: named in the paste, or added by a package in it. A line that takes one out does not count against a line that asks for it. */
  var seen = {}, gone = [], both = [];
  Object.keys(r.perms).forEach(function (p) { var q = r.perms[p]; if (r.removed[p]) { if (q.where.join() === 'app.json' && r.removed[p] === 'app.json') { gone.push(p); return; } both.push(p); } seen[p] = { from: 'in ' + q.where.join(' and '), bounds: q.bounds.slice() }; });
  r.npm.forEach(function (n) { (ADDS[n] || []).forEach(function (a) { known[n] = 1; if (r.removed[a[0]] && !seen[a[0]]) { add(gone, a[0]); return; } var by = 'added by ' + (a[1] ? 'the config plugin of ' : '') + n, q = seen[a[0]]; if (!q) q = seen[a[0]] = { from: by, bounds: [] }; else if (!/^in /.test(q.from)) q.from += ', ' + n; else return; q.bounds.push(bound({ max: a[2] && String(a[2]) })); }); });
  if (!seen[AD] && (bringers.length || lib.length)) { if (r.removed[AD]) add(gone, AD); else seen[AD] = { from: 'added by ' + bringers.concat(lib).slice(0, 3).join(', '), bounds: [''] }; }
  Object.keys(r.removed).forEach(function (p) { if (!seen[p]) add(gone, p); });
  function has(p) { return !!seen[p]; }
  function limit(b) { return b.indexOf('') >= 0 ? '' : b.filter(function (x, i) { return b.indexOf(x) === i; }).join(', or '); }
  var health = Object.keys(seen).filter(function (p) { return /^health\./.test(p); });
  if (health.length) seen['health.*'] = { from: seen[health[0]].from + ': ' + health.map(function (p) { var l = limit(seen[p].bounds); return p.slice(7) + (l ? ' (' + l + ')' : ''); }).join(', '), bounds: [''] };
  Object.keys(PERMS).forEach(function (p) {
    if (!seen[p]) return;
    var d = PERMS[p], by = p === 'health.*' ? 'Health permissions' : p, l = limit(seen[p].bounds), types = typeof d.rows === 'function' ? d.rows(has, health) : d.rows, ids = ORDER.filter(function (k) { return types[k]; });
    out.perms.push({ name: by, from: seen[p].from + (l ? ', ' + l : ''), limit: l, restricted: !!d.restricted, text: typeof d.text === 'function' ? d.text(has) : d.text, fix: p === AD ? d.fix : null, rows: ids, types: ids.map(function (k) { return ROWS[k][1]; }) });
    ids.forEach(function (k) { row(k, { by: (p === AD ? 'AD_ID permission' : by === p ? p + ' permission' : by) + (l ? ', ' + l : ''), what: types[k], sure: p === AD }, p === AD, false); });
  });
  if (both.length) out.warnings.push('One line in this paste asks for ' + codes(both) + ' and another takes ' + (both.length === 1 ? 'it' : 'them') + ' out. We show the rows. Your merged manifest shows which line wins.');
  var rest = gone.filter(function (p) { return p !== AD; });
  if (rest.length) out.warnings.push('Taken out here, so we show no row for ' + (rest.length === 1 ? 'it' : 'them') + ': ' + codes(rest) + '. Check in the merged manifest that no library brings ' + (rest.length === 1 ? 'it' : 'them') + ' back.');
  if (gone.indexOf(AD) >= 0 && out.sdks.length) out.warnings.push('The AD_ID permission is taken out, so the Advertising ID falls away. Installation IDs from Firebase and others are still a row under Device or other IDs.');
  if (gone.indexOf(AD) >= 0 && out.sdks.some(function (x) { return x.def.ads; })) out.warnings.push('Without the Advertising ID, AdMob can only show ads that are not personalised by it. Expect lower earnings.');
  if (r.catalog) out.warnings.push('Your Gradle file takes its libraries from a version catalog (<code>libs.…</code>), and the names are not in it. Paste <code>gradle/libs.versions.toml</code> below it.');
  out.rows = ORDER.filter(function (k) { return rows[k]; }).map(function (k) { return rows[k]; });
  out.otherPerms = Object.keys(seen).filter(function (p) { return !PERMS[p] && !/^health\./.test(p); });
  out.adid = out.perms.some(function (p) { return p.name === AD; });
  out.total = r.npm.length + r.pub.length + r.gradle.length; out.other = r.npm.concat(r.pub, r.gradle).filter(function (n) { return !known[n] && !/^(react|react-native|expo|react-dom|flutter|cupertino_icons|flutter_lints|meta|intl|path)$/.test(n) && !/^(androidx\.|org\.jetbrains\.kotlin|com\.google\.android\.material:|junit:|com\.google\.android\.gms:play-services-(base|basement|tasks|oss-licenses|measurement-)|com\.google\.firebase:firebase-(bom|common|components|annotations|encoders|datatransport|measurement-connector|iid-interop|.*-interop)|com\.facebook\.react:|firebase_core$|@react-native-firebase\/app$)/.test(n) && !(rows.ids && /firebase-(installations|sessions|config)$/.test(n)); });
  out.empty = !r.kinds.length;
  return out;
}
function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
function codes(a) { return a.map(function (p) { return '<code>' + esc(p) + '</code>'; }).join(', '); }
function markdown(o, done) {
  var L = ['# Google Play Data Safety checklist', '', 'Read from: ' + (o.kinds.join(', ') || 'nothing') + '. SDKs found: ' + o.sdks.length + '. Rows to check: ' + o.rows.length + '.', ''];
  if (o.rows.length) { L.push('## Rows in Play Console', ''); o.rows.forEach(function (r) { L.push('- [' + (done && done[r.id] ? 'x' : ' ') + '] **' + r.group + ' > ' + r.name + '**' + (r.sure ? '' : ' (depends on your use)') + (r.shared ? ' - collected and shared' : '')); r.why.forEach(function (w) { L.push('  - ' + w.by + ': ' + w.what); }); }); L.push(''); }
  L.push('## Declarations and links', ''); decl(o).forEach(function (d) { L.push('- [ ] ' + d.replace(/<[^>]+>/g, '')); }); L.push('');
  if (o.sdks.length) { L.push('## Privacy policy', ''); o.sdks.forEach(function (s) { L.push('- [ ] ' + s.def.name + ': ' + s.def.policy + (s.def.also ? ' ' + s.def.also : '') + ' Source: ' + s.def.src); }); L.push(''); }
  if (o.warnings.length) { L.push('## Read this too', ''); o.warnings.forEach(function (w) { L.push('- ' + w.replace(/<[^>]+>/g, '')); }); L.push(''); }
  L.push('## Not checked by this tool', ''); notChecked(o).forEach(function (x) { L.push('- ' + x.replace(/<[^>]+>/g, '')); }); L.push('');
  if (o.other.length) L.push('Not in the list of this scanner, look these up yourself: ' + o.other.join(', '), '');
  L.push('Static scan of pasted dependencies and manifest. Check transitive libraries in your merged manifest before you submit.', 'https://kelvarionworks.com/tools/play-data-safety-scanner/');
  return L.join('\n');
}
function decl(o) {
  var a = [];
  a.push(o.adid ? 'Advertising ID declaration: <strong>Yes</strong>, as long as the AD_ID permission is in the merged manifest.' : 'Advertising ID declaration: this tool saw no AD_ID permission in this paste. Look in your merged manifest before you answer.');
  if (o.ads) a.push('Ads declaration: <strong>Yes, my app contains ads</strong>.');
  else if (o.other.length) a.push('Ads declaration: no ad SDK that this tool knows is in here. Say yes if one of the packages it does not know shows ads.');
  else a.push('Ads declaration: this tool saw no ad SDK that it knows in this paste. If your app shows ads, say yes.');
  a.push('Privacy policy: a public web page, not a PDF, that opens without a login. Link it in Play Console and inside the app. An app that collects nothing needs one too.');
  a.push(o.account ? 'Account deletion: you use a library that can create accounts. If people can sign up in your app, Google wants a way to delete the account in the app, and a web address for it.' : 'Account deletion: this tool saw no library that it knows to create accounts. If people can create an account in your app, Google wants a way to delete it in the app, and a web address for it.');
  return a;
}
/* What no result of this tool covers. The unknown names of this paste come first; the rest is true of every paste. */
function notChecked(o) {
  var a = [];
  if (o.otherPerms.length) a.push('Not on the table of this tool: ' + codes(o.otherPerms));
  if (o.other.length) a.push('Packages that are not on its list: ' + codes(o.other.slice(0, 40)) + (o.other.length > 40 ? ' and ' + (o.other.length - 40) + ' more' : ''));
  if (o.catalog) a.push('The libraries that your Gradle file takes from a version catalog');
  a.push('What your own code collects and sends, and how you set up each SDK', 'Libraries and permissions that come with another library and are not in this paste', 'Whether a row that is shown is true for your app');
  return a;
}
var api = { knows: { sdks: SDKS.length, perms: Object.keys(PERMS).length, sdkNames: SDKS.map(function (d) { return d.name; }), permNames: Object.keys(PERMS).map(function (p) { return p === 'health.*' ? 'all Health Connect permissions' : p.replace(/^.*\./, ''); }) }, scan: scan, markdown: markdown, declarations: decl, notChecked: notChecked, SDKS: SDKS };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.KWPlay = api;
})(typeof window !== 'undefined' ? window : this);
