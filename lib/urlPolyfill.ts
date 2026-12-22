// The phone apps' JavaScript engine has only part of `URL`, which supabase-js needs whole.
// Browsers have it: `urlPolyfill.web.ts` is empty, so the web's first load leaves out the 47 KB.
import 'react-native-url-polyfill/auto'
