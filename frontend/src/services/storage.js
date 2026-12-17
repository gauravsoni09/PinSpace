export function getLocalStorageItem(key) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn(`Unable to read local storage key "${key}".`, error);
    return null;
  }
}
