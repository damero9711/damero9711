import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Alert,
  Platform,
  ActivityIndicator,
  KeyboardAvoidingView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Photo {
  id: string;
  base64_data: string;
  description: string;
}

export default function NewReport() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [addressLine2, setAddressLine2] = useState("");
  const [unitNumber, setUnitNumber] = useState("");
  const [date, setDate] = useState(new Date());
  const [bossEmail, setBossEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);

  useEffect(() => {
    loadSettings();
    requestPermissions();
  }, []);

  const requestPermissions = async () => {
    const { status: cameraStatus } = await ImagePicker.requestCameraPermissionsAsync();
    const { status: mediaStatus } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    
    if (cameraStatus !== "granted" || mediaStatus !== "granted") {
      Alert.alert(
        "Permisos requeridos",
        "Necesitamos acceso a la cámara y galería para funcionar correctamente."
      );
    }
  };

  const loadSettings = async () => {
    try {
      const response = await fetch(`${API_URL}/api/settings`);
      const data = await response.json();
      if (data.boss_email) {
        setBossEmail(data.boss_email);
      }
    } catch (error) {
      console.log("No settings found");
    }
  };

  const takePhoto = async () => {
    if (photos.length >= 10) {
      Alert.alert("Límite alcanzado", "Solo puedes agregar hasta 10 fotos por reporte.");
      return;
    }

    try {
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets[0].base64) {
        const newPhoto: Photo = {
          id: Date.now().toString(),
          base64_data: `data:image/jpeg;base64,${result.assets[0].base64}`,
          description: "",
        };
        setPhotos([...photos, newPhoto]);
      }
    } catch (error) {
      Alert.alert("Error", "No se pudo tomar la foto");
    }
  };

  const pickFromGallery = async () => {
    if (photos.length >= 10) {
      Alert.alert("Límite alcanzado", "Solo puedes agregar hasta 10 fotos por reporte.");
      return;
    }

    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.7,
        base64: true,
        allowsMultipleSelection: true,
        selectionLimit: 10 - photos.length,
      });

      if (!result.canceled) {
        const newPhotos: Photo[] = result.assets
          .filter((asset) => asset.base64)
          .slice(0, 10 - photos.length)
          .map((asset) => ({
            id: Date.now().toString() + Math.random(),
            base64_data: `data:image/jpeg;base64,${asset.base64}`,
            description: "",
          }));
        setPhotos([...photos, ...newPhotos]);
      }
    } catch (error) {
      Alert.alert("Error", "No se pudieron cargar las fotos");
    }
  };

  const removePhoto = (id: string) => {
    setPhotos(photos.filter((p) => p.id !== id));
  };

  const updatePhotoDescription = (id: string, desc: string) => {
    setPhotos(
      photos.map((p) => (p.id === id ? { ...p, description: desc } : p))
    );
  };

  const createAndSendReport = async () => {
    if (!bossEmail) {
      Alert.alert("Error", "Por favor configura el correo de tu jefe en Configuración.");
      return;
    }

    if (!description.trim()) {
      Alert.alert("Error", "Por favor describe el trabajo realizado.");
      return;
    }

    if (photos.length === 0) {
      Alert.alert("Error", "Por favor agrega al menos una foto.");
      return;
    }

    setSending(true);

    try {
      // Create report
      const reportData = {
        date: format(date, "yyyy-MM-dd"),
        description: description,
        address: address + (addressLine2 ? ", " + addressLine2 : ""),
        unit_number: unitNumber,
        photos: photos.map((p) => ({
          base64_data: p.base64_data,
          description: p.description,
        })),
        boss_email: bossEmail,
      };

      const createResponse = await fetch(`${API_URL}/api/reports`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(reportData),
      });

      const createResult = await createResponse.json();

      if (!createResponse.ok) {
        throw new Error(createResult.detail || "Error al crear el reporte");
      }

      // Send report
      const sendResponse = await fetch(
        `${API_URL}/api/reports/${createResult.id}/send`,
        {
          method: "POST",
        }
      );

      const sendResult = await sendResponse.json();

      if (!sendResponse.ok) {
        throw new Error(sendResult.detail || "Error al enviar el reporte");
      }

      Alert.alert(
        "Éxito",
        "El reporte ha sido creado y enviado al correo de tu jefe."
      );

      // Reset form
      setPhotos([]);
      setDescription("");
      setAddress("");
      setAddressLine2("");
      setUnitNumber("");
      setDate(new Date());
    } catch (error: any) {
      Alert.alert("Error", error.message || "No se pudo enviar el reporte");
    } finally {
      setSending(false);
    }
  };

  const generateDateOptions = () => {
    const options = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      options.push(d);
    }
    return options;
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
          {/* Date Selector */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Fecha del trabajo</Text>
            <TouchableOpacity
              style={styles.dateButton}
              onPress={() => setShowDatePicker(!showDatePicker)}
            >
              <Ionicons name="calendar" size={20} color="#4CAF50" />
              <Text style={styles.dateText}>
                {format(date, "EEEE, d 'de' MMMM yyyy", { locale: es })}
              </Text>
              <Ionicons
                name={showDatePicker ? "chevron-up" : "chevron-down"}
                size={20}
                color="#888"
              />
            </TouchableOpacity>

            {showDatePicker && (
              <ScrollView
                style={styles.datePickerContainer}
                horizontal
                showsHorizontalScrollIndicator={false}
              >
                {generateDateOptions().map((d, index) => (
                  <TouchableOpacity
                    key={index}
                    style={[
                      styles.dateOption,
                      format(d, "yyyy-MM-dd") === format(date, "yyyy-MM-dd") &&
                        styles.dateOptionSelected,
                    ]}
                    onPress={() => {
                      setDate(d);
                      setShowDatePicker(false);
                    }}
                  >
                    <Text style={styles.dateOptionDay}>
                      {format(d, "EEE", { locale: es })}
                    </Text>
                    <Text style={styles.dateOptionNumber}>{format(d, "d")}</Text>
                    <Text style={styles.dateOptionMonth}>
                      {format(d, "MMM", { locale: es })}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>

          {/* Address Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Ubicación del trabajo</Text>
            <View style={styles.inputWithIcon}>
              <Ionicons name="location" size={20} color="#4CAF50" />
              <TextInput
                style={styles.inputField}
                placeholder="Dirección del trabajo..."
                placeholderTextColor="#666"
                value={address}
                onChangeText={setAddress}
              />
            </View>
            <View style={[styles.inputWithIcon, { marginTop: 12 }]}>
              <Ionicons name="map" size={20} color="#4CAF50" />
              <TextInput
                style={styles.inputField}
                placeholder="Dirección línea 2 (opcional)..."
                placeholderTextColor="#666"
                value={addressLine2}
                onChangeText={setAddressLine2}
              />
            </View>
            <View style={[styles.inputWithIcon, { marginTop: 12 }]}>
              <Ionicons name="home" size={20} color="#4CAF50" />
              <TextInput
                style={styles.inputField}
                placeholder="Número de unidad / apartamento..."
                placeholderTextColor="#666"
                value={unitNumber}
                onChangeText={setUnitNumber}
              />
            </View>
          </View>

          {/* Photos Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>
              Fotos del trabajo ({photos.length}/10)
            </Text>

            <View style={styles.photoButtons}>
              <TouchableOpacity
                style={styles.photoButton}
                onPress={takePhoto}
                disabled={photos.length >= 10}
              >
                <Ionicons name="camera" size={24} color="#fff" />
                <Text style={styles.photoButtonText}>Tomar foto</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.photoButton, styles.galleryButton]}
                onPress={pickFromGallery}
                disabled={photos.length >= 10}
              >
                <Ionicons name="images" size={24} color="#fff" />
                <Text style={styles.photoButtonText}>Galería</Text>
              </TouchableOpacity>
            </View>

            {photos.length > 0 && (
              <ScrollView
                horizontal
                style={styles.photosContainer}
                showsHorizontalScrollIndicator={false}
              >
                {photos.map((photo, index) => (
                  <View key={photo.id} style={styles.photoItem}>
                    <Image
                      source={{ uri: photo.base64_data }}
                      style={styles.photoImage}
                    />
                    <TouchableOpacity
                      style={styles.removeButton}
                      onPress={() => removePhoto(photo.id)}
                    >
                      <Ionicons name="close-circle" size={24} color="#ff4444" />
                    </TouchableOpacity>
                    <TextInput
                      style={styles.photoDescription}
                      placeholder={`Foto ${index + 1}...`}
                      placeholderTextColor="#666"
                      value={photo.description}
                      onChangeText={(text) =>
                        updatePhotoDescription(photo.id, text)
                      }
                    />
                  </View>
                ))}
              </ScrollView>
            )}
          </View>

          {/* Description Section */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Descripción del trabajo</Text>
            <TextInput
              style={styles.descriptionInput}
              placeholder="Describe lo que hiciste hoy en el trabajo..."
              placeholderTextColor="#666"
              multiline
              numberOfLines={5}
              value={description}
              onChangeText={setDescription}
              textAlignVertical="top"
            />
          </View>

          {/* Boss Email Display */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Enviar a</Text>
            <View style={styles.emailDisplay}>
              <Ionicons name="mail" size={20} color="#4CAF50" />
              <Text style={styles.emailText}>
                {bossEmail || "No configurado - Ve a Configuración"}
              </Text>
            </View>
          </View>

          {/* Send Button */}
          <TouchableOpacity
            style={[
              styles.sendButton,
              (!bossEmail || !description.trim() || photos.length === 0) &&
                styles.sendButtonDisabled,
            ]}
            onPress={createAndSendReport}
            disabled={
              sending || !bossEmail || !description.trim() || photos.length === 0
            }
          >
            {sending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="send" size={20} color="#fff" />
                <Text style={styles.sendButtonText}>Enviar Reporte</Text>
              </>
            )}
          </TouchableOpacity>

          <View style={{ height: 30 }} />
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
  scrollView: {
    flex: 1,
    padding: 16,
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
  dateButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1a1a2e",
    padding: 16,
    borderRadius: 12,
    gap: 10,
  },
  dateText: {
    flex: 1,
    color: "#fff",
    fontSize: 15,
    textTransform: "capitalize",
  },
  datePickerContainer: {
    marginTop: 12,
  },
  dateOption: {
    alignItems: "center",
    backgroundColor: "#1a1a2e",
    padding: 12,
    borderRadius: 12,
    marginRight: 10,
    minWidth: 65,
  },
  dateOptionSelected: {
    backgroundColor: "#4CAF50",
  },
  dateOptionDay: {
    color: "#888",
    fontSize: 12,
    textTransform: "capitalize",
  },
  dateOptionNumber: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "bold",
    marginVertical: 4,
  },
  dateOptionMonth: {
    color: "#888",
    fontSize: 12,
    textTransform: "capitalize",
  },
  photoButtons: {
    flexDirection: "row",
    gap: 12,
  },
  photoButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4CAF50",
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  galleryButton: {
    backgroundColor: "#2196F3",
  },
  photoButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  photosContainer: {
    marginTop: 16,
  },
  photoItem: {
    marginRight: 12,
    position: "relative",
  },
  photoImage: {
    width: 150,
    height: 150,
    borderRadius: 12,
  },
  removeButton: {
    position: "absolute",
    top: -8,
    right: -8,
    backgroundColor: "#0f0f1a",
    borderRadius: 12,
  },
  photoDescription: {
    backgroundColor: "#1a1a2e",
    color: "#fff",
    padding: 8,
    borderRadius: 8,
    marginTop: 8,
    fontSize: 12,
    width: 150,
  },
  descriptionInput: {
    backgroundColor: "#1a1a2e",
    color: "#fff",
    padding: 16,
    borderRadius: 12,
    fontSize: 15,
    minHeight: 120,
  },
  emailDisplay: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1a1a2e",
    padding: 16,
    borderRadius: 12,
    gap: 10,
  },
  emailText: {
    color: "#fff",
    fontSize: 15,
  },
  sendButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4CAF50",
    padding: 18,
    borderRadius: 12,
    gap: 10,
  },
  sendButtonDisabled: {
    backgroundColor: "#333",
  },
  sendButtonText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "bold",
  },
  inputWithIcon: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1a1a2e",
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  inputField: {
    flex: 1,
    color: "#fff",
    fontSize: 15,
  },
});
