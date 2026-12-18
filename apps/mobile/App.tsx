import "./i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, Platform, Pressable, SafeAreaView, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { api, getToken, setToken } from "./src/api";
import { LocationProvider } from "./src/location";
import { NavProvider, SessionProvider, type NavApi, type SessionApi } from "./src/state";
import { ThemeProvider, useTheme } from "./src/theme";
import { isTab, type Screen, type User } from "./src/types";
import { ConsentBanner } from "./src/ui";
import { BookingScreen, BookingsScreen, BillingScreen, HistoryScreen, IdentityScreen, NotificationsScreen, PrivacyScreen, ProfileScreen, ReferralsScreen, ReservationsScreen, SettingsScreen, TravelScreen } from "./src/screens/account";
import { ChannelsScreen, GroupBoardScreen, GroupScreen, MenuScreen, PassportScreen, WalletScreen, groupTokenFromUrl } from "./src/screens/platform";
import { AuthScreen, OnboardingScreen } from "./src/screens/auth";
import { DiscoverScreen, HomeScreen, RestaurantScreen, SavedScreen } from "./src/screens/concierge";
import { AdminAuditScreen, AdminBookingsScreen, AdminContactsScreen, AdminDisputesScreen, AdminFeedbackScreen, AdminFlagsScreen, AdminHomeScreen, AdminLoyaltyScreen, AdminOffersScreen, AdminPeopleScreen, AdminRestaurantScreen, AdminReviewsScreen } from "./src/screens/admin";
import { CollectionsScreen, DealsScreen, DeskScreen, LoyaltyScreen, MembershipScreen, RedeemScreen } from "./src/screens/commerce";
import { CitiesScreen, CityScreen, CookiesScreen, FaqScreen, HouseScreen, PricingScreen, PrivacyPolicyScreen, TermsScreen, WelcomeScreen } from "./src/screens/public";

export function App() {
  return (
    <ThemeProvider>
      <LocationProvider>
        <Root />
      </LocationProvider>
    </ThemeProvider>
  );
}

function Root() {
  const { t } = useTranslation();
  const { styles, isDark, activeColors, toggleTheme } = useTheme();
  const [stack, setStack] = useState<Screen[]>([{ name: "boot" }]);
  const [user, setUser] = useState<User | null>(null);
  const [demo, setDemo] = useState(false);
  const [pendingQuery, setPendingState] = useState("");
  const afterRef = useRef<Screen | null>(null);
  const pendingGroup = useRef<string | null>(null);
  const screen = stack[stack.length - 1] ?? { name: "boot" };

  const push = useCallback((next: Screen) => setStack((current) => [...current, next]), []);
  const back = useCallback(() => setStack((current) => (current.length > 1 ? current.slice(0, -1) : current)), []);
  const replace = useCallback((next: Screen) => setStack([next]), []);
  const tab = useCallback((name: "home" | "discover" | "saved" | "profile" | "bookings") => setStack([{ name }]), []);
  const setPendingQuery = useCallback((query: string) => setPendingState(query), []);
  const setAfterAuth = useCallback((next: Screen | null) => {
    afterRef.current = next;
  }, []);

  const enter = useCallback((next: User) => {
    setUser(next);
    const dest = next.onboardingCompleted ? (afterRef.current ?? { name: "home" as const }) : { name: "onboarding" as const };
    if (next.onboardingCompleted) afterRef.current = null;
    const token = pendingGroup.current;
    pendingGroup.current = null;
    setStack(token ? [dest, { name: "groupBoard", token }] : [dest]);
    registerPush().catch(() => undefined);
  }, []);

  const signOut = useCallback(() => {
    void api("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    void setToken(null);
    setUser(null);
    afterRef.current = null;
    setStack([{ name: "welcome" }]);
  }, []);

  useEffect(() => {
    let gone = false;
    api<{ mode: string }>("/api/health")
      .then((health) => {
        if (!gone && health.mode === "demo") setDemo(true);
      })
      .catch(() => undefined);
    getToken()
      .then((token) => (token ? api<{ user: User | null }>("/api/auth/me") : Promise.resolve({ user: null })))
      .then((result) => {
        if (gone) return;
        if (!result.user) {
          const token = pendingGroup.current;
          pendingGroup.current = null;
          setStack(token ? [{ name: "welcome" }, { name: "groupBoard", token }] : [{ name: "welcome" }]);
          return;
        }
        enter(result.user);
      })
      .catch(() => {
        if (gone) return;
        const token = pendingGroup.current;
        pendingGroup.current = null;
        setStack(token ? [{ name: "welcome" }, { name: "groupBoard", token }] : [{ name: "welcome" }]);
      });
    return () => {
      gone = true;
    };
  }, [enter]);

  const openGroupUrl = useCallback((url: string | null | undefined) => {
    if (!url) return;
    const token = groupTokenFromUrl(url);
    if (!token) return;
    setStack((current) => {
      const top = current[current.length - 1];
      if (!top || top.name === "boot") {
        pendingGroup.current = token;
        return current;
      }
      if (top.name === "groupBoard" && top.token === token) return current;
      return [...current, { name: "groupBoard", token }];
    });
  }, []);

  useEffect(() => {
    Linking.getInitialURL().then(openGroupUrl).catch(() => undefined);
    const subscription = Linking.addEventListener("url", (event) => openGroupUrl(event.url));
    return () => subscription.remove();
  }, [openGroupUrl]);

  const nav = useMemo<NavApi>(() => ({ push, back, replace, tab }), [push, back, replace, tab]);
  const session = useMemo<SessionApi>(
    () => ({ user, setUser, enter, signOut, pendingQuery, setPendingQuery, demo, setAfterAuth }),
    [user, enter, signOut, pendingQuery, setPendingQuery, demo, setAfterAuth],
  );

  const showTabs = Boolean(user) && isTab(screen);

  return (
    <NavProvider value={nav}>
      <SessionProvider value={session}>
        <SafeAreaView style={styles.screen}>
          <StatusBar style={isDark ? "light" : "dark"} />
          <View style={styles.themeBar}>
            <Pressable onPress={toggleTheme} style={styles.themePill} accessibilityRole="button" accessibilityLabel={isDark ? "Switch to light mode" : "Switch to dark mode"}>
              <Text style={styles.themePillText}>{isDark ? "Light" : "Dark"}</Text>
            </Pressable>
          </View>
          {demo && user ? (
            <Text style={styles.banner}>Demo mode. Accounts and bookings stay on this server until Supabase is connected.</Text>
          ) : null}
          <View style={styles.stack}>
            {stack.map((item, index) => (
              <View
                key={screenKey(item, index)}
                style={index === stack.length - 1 ? styles.stack : styles.hidden}
                pointerEvents={index === stack.length - 1 ? "auto" : "none"}
              >
                {renderScreen(item)}
              </View>
            ))}
          </View>
          <ConsentBanner lift={showTabs} />
          {showTabs ? (
            <View style={styles.tabs}>
              {(
                [
                  ["home", t("tabs.home")],
                  ["discover", t("tabs.discover")],
                  ["bookings", "Plans"],
                  ["saved", t("tabs.saved")],
                  ["profile", t("tabs.profile")],
                ] as const
              ).map(([name, label]) => (
                <Pressable key={name} onPress={() => tab(name)} style={styles.tab}>
                  <Text style={[styles.tabLabel, screen.name === name && styles.tabOn]}>{label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {screen.name === "boot" ? (
            <View style={[styles.center, { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }]}>
              <ActivityIndicator color={activeColors.coral} />
            </View>
          ) : null}
        </SafeAreaView>
      </SessionProvider>
    </NavProvider>
  );
}

function renderScreen(screen: Screen) {
  switch (screen.name) {
    case "boot":
      return null;
    case "welcome":
      return <WelcomeScreen />;
    case "auth":
      return <AuthScreen initialMode={screen.mode} />;
    case "onboarding":
      return <OnboardingScreen />;
    case "home":
      return <HomeScreen />;
    case "discover":
      return <DiscoverScreen />;
    case "saved":
      return <SavedScreen />;
    case "profile":
      return <ProfileScreen />;
    case "restaurant":
      return (
        <RestaurantScreen
          id={screen.id}
          channel={screen.channel}
          date={screen.date}
          time={screen.time}
          partySize={screen.partySize}
          occasion={screen.occasion}
          searchId={screen.searchId}
        />
      );
    case "bookings":
      return <BookingsScreen />;
    case "deals":
      return <DealsScreen />;
    case "membership":
      return <MembershipScreen />;
    case "loyalty":
      return <LoyaltyScreen />;
    case "collections":
      return <CollectionsScreen />;
    case "redeem":
      return <RedeemScreen />;
    case "desk":
      return <DeskScreen />;
    case "booking":
      return <BookingScreen id={screen.id} />;
    case "history":
      return <HistoryScreen />;
    case "travel":
      return <TravelScreen />;
    case "group":
      return <GroupScreen />;
    case "groupBoard":
      return <GroupBoardScreen id={screen.id} token={screen.token} />;
    case "passport":
      return <PassportScreen />;
    case "wallet":
      return <WalletScreen />;
    case "menu":
      return <MenuScreen id={screen.id} />;
    case "channels":
      return <ChannelsScreen />;
    case "referrals":
      return <ReferralsScreen />;
    case "reservations":
      return <ReservationsScreen />;
    case "settings":
      return <SettingsScreen />;
    case "privacy":
      return <PrivacyScreen />;
    case "billing":
      return <BillingScreen />;
    case "notifications":
      return <NotificationsScreen />;
    case "identity":
      return <IdentityScreen />;
    case "pricing":
      return <PricingScreen />;
    case "faq":
      return <FaqScreen />;
    case "terms":
      return <TermsScreen />;
    case "privacyPolicy":
      return <PrivacyPolicyScreen />;
    case "cookies":
      return <CookiesScreen />;
    case "cities":
      return <CitiesScreen />;
    case "city":
      return <CityScreen slug={screen.slug} />;
    case "house":
      return <HouseScreen id={screen.id} cityName={screen.cityName} />;
    case "admin":
      return <AdminHomeScreen />;
    case "adminRestaurant":
      return <AdminRestaurantScreen id={screen.id} />;
    case "adminReviews":
      return <AdminReviewsScreen />;
    case "adminContacts":
      return <AdminContactsScreen />;
    case "adminFlags":
      return <AdminFlagsScreen />;
    case "adminBookings":
      return <AdminBookingsScreen />;
    case "adminOffers":
      return <AdminOffersScreen />;
    case "adminLoyalty":
      return <AdminLoyaltyScreen />;
    case "adminPeople":
      return <AdminPeopleScreen />;
    case "adminDisputes":
      return <AdminDisputesScreen />;
    case "adminFeedback":
      return <AdminFeedbackScreen />;
    case "adminAudit":
      return <AdminAuditScreen />;
    default:
      return null;
  }
}

function screenKey(screen: Screen, index: number): string {
  switch (screen.name) {
    case "restaurant":
    case "booking":
    case "house":
    case "adminRestaurant":
      return `${screen.name}-${screen.id}`;
    case "groupBoard":
      return `group-${screen.token ?? screen.id ?? index}`;
    case "city":
      return `city-${screen.slug}`;
    case "auth":
      return `auth-${screen.mode ?? "login"}`;
    default:
      return `${screen.name}-${index}`;
  }
}

async function registerPush() {
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return;
  const token = await Notifications.getExpoPushTokenAsync({ projectId });
  await api("/api/push/register", {
    method: "POST",
    body: JSON.stringify({ token: token.data, platform: Platform.OS }),
  });
}
