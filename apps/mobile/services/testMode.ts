/**
 * True in local Expo Go / dev builds and internal friend-testing preview APKs
 * (`EXPO_PUBLIC_TEST_MODE="true"`), automatically false in production builds.
 */
export const IS_TEST_MODE =
  __DEV__ || process.env.EXPO_PUBLIC_TEST_MODE === 'true';
