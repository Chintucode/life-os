/**
 * Tiny non-secret key/value store (SecureStore is for the JWT only).
 * Backed by SecureStore anyway to avoid an extra dependency — values
 * here are small strings (username, flags).
 */
import * as SecureStore from "expo-secure-store";

const prefs = {
  async get(key: string) { return SecureStore.getItemAsync(`pref_${key}`); },
  async set(key: string, value: string) { return SecureStore.setItemAsync(`pref_${key}`, value); },
  async del(key: string) { return SecureStore.deleteItemAsync(`pref_${key}`); },
};

export default prefs;
