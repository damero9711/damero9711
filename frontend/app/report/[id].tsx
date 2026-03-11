import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Dimensions,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { format } from "date-fns";
import { es } from "date-fns/locale";

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const { width } = Dimensions.get("window");

interface Photo {
  id: string;
  base64_data: string;
  description: string;
}

interface Report {
  id: string;
  date: string;
  description: string;
  photos: Photo[];
  boss_email: string;
  sent: boolean;
  sent_at: string | null;
  created_at: string;
}

export default function ReportDetail() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState<number>(0);

  useEffect(() => {
    loadReport();
  }, [id]);

  const loadReport = async () => {
    try {
      const response = await fetch(`${API_URL}/api/reports/${id}`);
      if (!response.ok) {
        throw new Error("Report not found");
      }
      const data = await response.json();
      setReport(data);
    } catch (error) {
      Alert.alert("Error", "No se pudo cargar el reporte");
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const resendReport = async () => {
    if (!report) return;

    Alert.alert(
      "Reenviar Reporte",
      `¿Deseas reenviar este reporte a ${report.boss_email}?`,
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Reenviar",
          onPress: async () => {
            setSending(true);
            try {
              const response = await fetch(
                `${API_URL}/api/reports/${id}/send`,
                {
                  method: "POST",
                }
              );

              if (!response.ok) {
                throw new Error("Error sending");
              }

              Alert.alert("Éxito", "El reporte ha sido enviado nuevamente.");
              loadReport();
            } catch (error) {
              Alert.alert("Error", "No se pudo enviar el reporte.");
            } finally {
              setSending(false);
            }
          },
        },
      ]
    );
  };

  const deleteReport = async () => {
    Alert.alert(
      "Eliminar Reporte",
      "¿Estás seguro de que deseas eliminar este reporte? Esta acción no se puede deshacer.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Eliminar",
          style: "destructive",
          onPress: async () => {
            setDeleting(true);
            try {
              const response = await fetch(`${API_URL}/api/reports/${id}`, {
                method: "DELETE",
              });

              if (!response.ok) {
                throw new Error("Error deleting");
              }

              Alert.alert("Éxito", "El reporte ha sido eliminado.");
              router.back();
            } catch (error) {
              Alert.alert("Error", "No se pudo eliminar el reporte.");
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return format(date, "EEEE, d 'de' MMMM yyyy", { locale: es });
    } catch {
      return dateStr;
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#4CAF50" />
        </View>
      </SafeAreaView>
    );
  }

  if (!report) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.errorText}>Reporte no encontrado</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      <ScrollView style={styles.scrollView}>
        {/* Back Button */}
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
          <Text style={styles.backButtonText}>Volver</Text>
        </TouchableOpacity>

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.dateContainer}>
            <Ionicons name="calendar" size={20} color="#4CAF50" />
            <Text style={styles.dateText}>{formatDate(report.date)}</Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              report.sent ? styles.sentBadge : styles.pendingBadge,
            ]}
          >
            <Ionicons
              name={report.sent ? "checkmark-circle" : "time"}
              size={16}
              color={report.sent ? "#4CAF50" : "#FFC107"}
            />
            <Text
              style={[
                styles.statusText,
                report.sent ? styles.sentText : styles.pendingText,
              ]}
            >
              {report.sent ? "Enviado" : "Pendiente"}
            </Text>
          </View>
        </View>

        {/* Photo Gallery */}
        {report.photos.length > 0 && (
          <View style={styles.gallerySection}>
            <Text style={styles.sectionTitle}>
              Fotos ({report.photos.length})
            </Text>

            {/* Main Photo */}
            <View style={styles.mainPhotoContainer}>
              <Image
                source={{ uri: report.photos[selectedPhoto].base64_data }}
                style={styles.mainPhoto}
                resizeMode="contain"
              />
              {report.photos[selectedPhoto].description && (
                <View style={styles.photoDescriptionContainer}>
                  <Text style={styles.photoDescriptionText}>
                    {report.photos[selectedPhoto].description}
                  </Text>
                </View>
              )}
            </View>

            {/* Thumbnails */}
            {report.photos.length > 1 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.thumbnailsContainer}
              >
                {report.photos.map((photo, index) => (
                  <TouchableOpacity
                    key={photo.id || index}
                    onPress={() => setSelectedPhoto(index)}
                    style={[
                      styles.thumbnail,
                      selectedPhoto === index && styles.thumbnailSelected,
                    ]}
                  >
                    <Image
                      source={{ uri: photo.base64_data }}
                      style={styles.thumbnailImage}
                    />
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
          </View>
        )}

        {/* Description */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Descripción del trabajo</Text>
          <View style={styles.descriptionCard}>
            <Text style={styles.descriptionText}>{report.description}</Text>
          </View>
        </View>

        {/* Email Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Enviado a</Text>
          <View style={styles.emailCard}>
            <Ionicons name="mail" size={20} color="#4CAF50" />
            <Text style={styles.emailText}>{report.boss_email}</Text>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.resendButton}
            onPress={resendReport}
            disabled={sending}
          >
            {sending ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="send" size={18} color="#fff" />
                <Text style={styles.resendButtonText}>Reenviar</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.deleteButton}
            onPress={deleteReport}
            disabled={deleting}
          >
            {deleting ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name="trash" size={18} color="#fff" />
                <Text style={styles.deleteButtonText}>Eliminar</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        <View style={{ height: 30 }} />
      </ScrollView>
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
  errorText: {
    color: "#888",
    fontSize: 16,
  },
  scrollView: {
    flex: 1,
    padding: 16,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  backButtonText: {
    color: "#fff",
    fontSize: 16,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  dateContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  dateText: {
    color: "#fff",
    fontSize: 16,
    textTransform: "capitalize",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    gap: 6,
  },
  sentBadge: {
    backgroundColor: "rgba(76, 175, 80, 0.2)",
  },
  pendingBadge: {
    backgroundColor: "rgba(255, 193, 7, 0.2)",
  },
  statusText: {
    fontSize: 14,
    fontWeight: "600",
  },
  sentText: {
    color: "#4CAF50",
  },
  pendingText: {
    color: "#FFC107",
  },
  gallerySection: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
    marginBottom: 12,
  },
  mainPhotoContainer: {
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#1a1a2e",
  },
  mainPhoto: {
    width: "100%",
    height: width - 32,
    backgroundColor: "#1a1a2e",
  },
  photoDescriptionContainer: {
    padding: 12,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  photoDescriptionText: {
    color: "#fff",
    fontSize: 14,
  },
  thumbnailsContainer: {
    marginTop: 12,
  },
  thumbnail: {
    marginRight: 8,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    overflow: "hidden",
  },
  thumbnailSelected: {
    borderColor: "#4CAF50",
  },
  thumbnailImage: {
    width: 60,
    height: 60,
  },
  section: {
    marginBottom: 24,
  },
  descriptionCard: {
    backgroundColor: "#1a1a2e",
    padding: 16,
    borderRadius: 12,
  },
  descriptionText: {
    color: "#ccc",
    fontSize: 15,
    lineHeight: 22,
  },
  emailCard: {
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
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  resendButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#4CAF50",
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  resendButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  deleteButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f44336",
    padding: 16,
    borderRadius: 12,
    gap: 8,
  },
  deleteButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
});
