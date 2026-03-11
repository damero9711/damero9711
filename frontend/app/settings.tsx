import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function Settings() {
  const [bossEmail, setBossEmail] = useState("");
  const [originalEmail, setOriginalEmail] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const response = await fetch(`${API_URL}/api/settings`);
      const data = await response.json();
      if (data.boss_email) {
        setBossEmail(data.boss_email);
        setOriginalEmail(data.boss_email);
      }
    } catch (error) {
      console.error("Error loading settings:", error);
    } finally {
      setLoading(false);
    }
  };

  const validateEmail = (email: string) => {
    const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return regex.test(email);
  };

  const saveSettings = async () => {
    if (!bossEmail.trim()) {
      Alert.alert("Error", "Por favor ingresa el correo de tu jefe.");
      return;
    }

    if (!validateEmail(bossEmail)) {
      Alert.alert("Error", "Por favor ingresa un correo electrónico válido.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(`${API_URL}/api/settings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ boss_email: bossEmail }),
      });

      if (!response.ok) {
        throw new Error("Error al guardar");
      }

      setOriginalEmail(bossEmail);
      Alert.alert("Éxito", "El correo del jefe ha sido guardado correctamente.");
    } catch (error) {
      Alert.alert("Error", "No se pudo guardar la configuración.");
    } finally {
      setSaving(false);
    }
  };

  const hasChanges = bossEmail !== originalEmail;

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4CAF50" />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView style={styles.content}>
          {/* Info Card */}
          <View style={styles.infoCard}>
            <Ionicons name="information-circle" size={24} color="#2196F3" />
            <Text style={styles.infoText}>
              Configura el correo electrónico de tu jefe para recibir los
              reportes de trabajo.
            </Text>
          </View>

          {/* Email Input Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Correo del Jefe</Text>
            <View style={styles.inputContainer}>
              <Ionicons name="mail" size={20} color="#4CAF50" />
              <TextInput
                style={styles.input}
                placeholder="ejemplo@correo.com"
                placeholderTextColor="#666"
                value={bossEmail}
                onChangeText={setBossEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
              {bossEmail.length > 0 && (
                <TouchableOpacity onPress={() => setBossEmail("")}>
                  <Ionicons name="close-circle" size={20} color="#666" />
                </TouchableOpacity>
              )}
            </View>

            {bossEmail.length > 0 && !validateEmail(bossEmail) && (
              <View style={styles.errorContainer}>
                <Ionicons name="warning" size={16} color="#ff4444" />
                <Text style={styles.errorText}>Correo electrónico inválido</Text>
              </View>
            )}
          </View>

          {/* Tips Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Consejos</Text>
            <View style={styles.tipCard}>
              <View style={styles.tipItem}>
                <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                <Text style={styles.tipText}>
                  Verifica que el correo sea correcto
                </Text>
              </View>
              <View style={styles.tipItem}>
                <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                <Text style={styles.tipText}>
                  Puedes usar Gmail, Yahoo, Outlook, etc.
                </Text>
              </View>
              <View style={styles.tipItem}>
                <Ionicons name="checkmark-circle" size={18} color="#4CAF50" />
                <Text style={styles.tipText}>
                  Los reportes llegarán con fotos adjuntas
                </Text>
              </View>
            </View>
          </View>

          {/* Save Button */}
          <TouchableOpacity
            style={[
              styles.saveButton,
              (!hasChanges || !validateEmail(bossEmail)) &&
                styles.saveButtonDisabled,
            ]}
            onPress={saveSettings}
            disabled={saving || !hasChanges || !validateEmail(bossEmail)}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="save" size={20} color="#fff" />
                <Text style={styles.saveButtonText}>Guardar Configuración</Text>
              </>
            )}
          </TouchableOpacity>

          {/* App Info */}
          <View style={styles.appInfo}>
            <Text style={styles.appInfoTitle}>HECOS Renovations</Text>
            <Text style={styles.appInfoVersion}>Versión 1.0.0</Text>
            <Text style={styles.appInfoSlogan}>We transform your spaces into your favorite places</Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0f0f1a",
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    flex: 1,
    padding: 16,
  },
  infoCard: {
    flexDirection: "row",
    backgroundColor: "rgba(33, 150, 243, 0.1)",
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
    gap: 12,
    alignItems: "flex-start",
  },
  infoText: {
    flex: 1,
    color: "#2196F3",
    fontSize: 14,
    lineHeight: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 12,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1a1a2e",
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  input: {
    flex: 1,
    color: "#fff",
    fontSize: 16,
  },
  errorContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    gap: 6,
  },
  errorText: {
    color: "#ff4444",
    fontSize: 13,
  },
  tipCard: {
    backgroundColor: "#1a1a2e",
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  tipItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  tipText: {
    color: "#ccc",
    fontSize: 14,
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4CAF50",
    padding: 18,
    borderRadius: 12,
    gap: 10,
    marginTop: 8,
  },
  saveButtonDisabled: {
    backgroundColor: "#333",
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "bold",
  },
  appInfo: {
    alignItems: "center",
    marginTop: 40,
    paddingBottom: 30,
  },
  appInfoTitle: {
    color: "#4CAF50",
    fontSize: 16,
    fontWeight: "bold",
  },
  appInfoVersion: {
    color: "#555",
    fontSize: 12,
    marginTop: 4,
  },
  appInfoSlogan: {
    color: "#888",
    fontSize: 11,
    marginTop: 8,
    fontStyle: "italic",
  },
});
