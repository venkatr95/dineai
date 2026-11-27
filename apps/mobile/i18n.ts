import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { getLocales } from "expo-localization";
import * as SecureStore from "expo-secure-store";
import { translations } from "@dineai/config";

i18n.use(initReactI18next).init({
  resources: translations,
  lng: getLocales()[0]?.languageCode || "en",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

SecureStore.getItemAsync("dineai_lang")
  .then((code) => {
    if (code) void i18n.changeLanguage(code);
  })
  .catch(() => undefined);

export default i18n;
