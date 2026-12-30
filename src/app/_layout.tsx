import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Splash screen is not available on every platform (for example web).
});

const AppTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: Colors.focus,
    background: Colors.background,
    card: Colors.background,
    text: Colors.text,
    border: Colors.border,
    notification: Colors.live,
  },
};

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {
      // Ignore: the splash screen may already be hidden.
    });
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider value={AppTheme}>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
            animation: Platform.OS === 'web' ? 'none' : 'fade',
          }}>
          <Stack.Screen name="index" />
          <Stack.Screen
            name="player/[id]"
            options={{ contentStyle: { backgroundColor: Colors.black } }}
          />
        </Stack>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
