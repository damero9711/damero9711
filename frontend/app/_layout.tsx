import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Platform, StatusBar, View, Image, StyleSheet } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

const LogoHeader = () => (
  <View style={headerStyles.container}>
    <Image
      source={require("../assets/images/company-logo.png")}
      style={headerStyles.logo}
      resizeMode="contain"
    />
  </View>
);

const headerStyles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    height: 55,
    width: 220,
  },
});

export default function Layout() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor="#1a1a2e" />
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: "#4CAF50",
          tabBarInactiveTintColor: "#888",
          tabBarStyle: {
            backgroundColor: "#1a1a2e",
            borderTopColor: "#333",
            borderTopWidth: 1,
            paddingBottom: Platform.OS === "ios" ? 20 : 8,
            paddingTop: 8,
            height: Platform.OS === "ios" ? 85 : 65,
          },
          headerStyle: {
            backgroundColor: "#1a1a2e",
            height: Platform.OS === "ios" ? 100 : 80,
          },
          headerTintColor: "#fff",
          headerTitleStyle: {
            fontWeight: "bold",
          },
          headerTitle: () => <LogoHeader />,
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: "Nuevo Reporte",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="add-circle" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: "Historial",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="calendar" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: "Configuración",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="settings" size={size} color={color} />
            ),
          }}
        />
        <Tabs.Screen
          name="report/[id]"
          options={{
            href: null,
            title: "Detalle",
          }}
        />
      </Tabs>
    </SafeAreaProvider>
  );
}
