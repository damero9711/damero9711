import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { format, getYear, getMonth } from "date-fns";
import { es } from "date-fns/locale";

const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

interface Report {
  id: string;
  date: string;
  description: string;
  photos: { id: string; base64_data: string; description: string }[];
  boss_email: string;
  sent: boolean;
  sent_at: string | null;
  created_at: string;
}

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

export default function History() {
  const router = useRouter();
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedYear, setSelectedYear] = useState(getYear(new Date()));
  const [selectedMonth, setSelectedMonth] = useState(getMonth(new Date()) + 1);

  const loadReports = useCallback(async () => {
    try {
      const response = await fetch(
        `${API_URL}/api/reports?month=${selectedMonth}&year=${selectedYear}`
      );
      const data = await response.json();
      setReports(data);
    } catch (error) {
      console.error("Error loading reports:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedMonth, selectedYear]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const onRefresh = () => {
    setRefreshing(true);
    loadReports();
  };

  const years = [];
  const currentYear = getYear(new Date());
  for (let y = currentYear; y >= currentYear - 5; y--) {
    years.push(y);
  }

  const formatDate = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      return format(date, "EEEE d 'de' MMMM", { locale: es });
    } catch {
      return dateStr;
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom"]}>
      {/* Year Selector */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.yearSelector}
        contentContainerStyle={styles.yearSelectorContent}
      >
        {years.map((year) => (
          <TouchableOpacity
            key={year}
            style={[
              styles.yearButton,
              selectedYear === year && styles.yearButtonSelected,
            ]}
            onPress={() => setSelectedYear(year)}
          >
            <Text
              style={[
                styles.yearText,
                selectedYear === year && styles.yearTextSelected,
              ]}
            >
              {year}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Month Selector */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.monthSelector}
        contentContainerStyle={styles.monthSelectorContent}
      >
        {MONTHS.map((month, index) => (
          <TouchableOpacity
            key={month}
            style={[
              styles.monthButton,
              selectedMonth === index + 1 && styles.monthButtonSelected,
            ]}
            onPress={() => setSelectedMonth(index + 1)}
          >
            <Text
              style={[
                styles.monthText,
                selectedMonth === index + 1 && styles.monthTextSelected,
              ]}
            >
              {month.substring(0, 3)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Reports List */}
      <ScrollView
        style={styles.reportsList}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#4CAF50"
          />
        }
      >
        {loading ? (
          <ActivityIndicator
            size="large"
            color="#4CAF50"
            style={styles.loader}
          />
        ) : reports.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="document-text-outline" size={64} color="#444" />
            <Text style={styles.emptyText}>No hay reportes este mes</Text>
            <Text style={styles.emptySubtext}>
              Los reportes que envíes aparecerán aquí
            </Text>
          </View>
        ) : (
          reports.map((report) => (
            <TouchableOpacity
              key={report.id}
              style={styles.reportCard}
              onPress={() => router.push(`/report/${report.id}`)}
            >
              <View style={styles.reportHeader}>
                <View style={styles.reportDateContainer}>
                  <Ionicons name="calendar" size={16} color="#4CAF50" />
                  <Text style={styles.reportDate}>
                    {formatDate(report.date)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    report.sent ? styles.sentBadge : styles.pendingBadge,
                  ]}
                >
                  <Ionicons
                    name={report.sent ? "checkmark-circle" : "time"}
                    size={14}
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

              <Text style={styles.reportDescription} numberOfLines={2}>
                {report.description}
              </Text>

              <View style={styles.reportFooter}>
                <View style={styles.photosPreview}>
                  {report.photos.slice(0, 3).map((photo, index) => (
                    <Image
                      key={photo.id || index}
                      source={{ uri: photo.base64_data }}
                      style={[
                        styles.previewImage,
                        { marginLeft: index > 0 ? -15 : 0 },
                      ]}
                    />
                  ))}
                  {report.photos.length > 3 && (
                    <View style={[styles.previewImage, styles.morePhotos]}>
                      <Text style={styles.morePhotosText}>
                        +{report.photos.length - 3}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={styles.photoCount}>
                  <Ionicons name="images" size={14} color="#888" />
                  <Text style={styles.photoCountText}>
                    {report.photos.length} fotos
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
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
  yearSelector: {
    maxHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  yearSelectorContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 10,
  },
  yearButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#1a1a2e",
    marginRight: 10,
  },
  yearButtonSelected: {
    backgroundColor: "#4CAF50",
  },
  yearText: {
    color: "#888",
    fontSize: 14,
    fontWeight: "600",
  },
  yearTextSelected: {
    color: "#fff",
  },
  monthSelector: {
    maxHeight: 50,
    borderBottomWidth: 1,
    borderBottomColor: "#222",
  },
  monthSelectorContent: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
  },
  monthButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: "#1a1a2e",
    marginRight: 8,
  },
  monthButtonSelected: {
    backgroundColor: "#2196F3",
  },
  monthText: {
    color: "#888",
    fontSize: 13,
  },
  monthTextSelected: {
    color: "#fff",
  },
  reportsList: {
    flex: 1,
    padding: 16,
  },
  loader: {
    marginTop: 50,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 80,
  },
  emptyText: {
    color: "#888",
    fontSize: 18,
    marginTop: 16,
  },
  emptySubtext: {
    color: "#555",
    fontSize: 14,
    marginTop: 8,
  },
  reportCard: {
    backgroundColor: "#1a1a2e",
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
  },
  reportHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  reportDateContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reportDate: {
    color: "#fff",
    fontSize: 14,
    textTransform: "capitalize",
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  sentBadge: {
    backgroundColor: "rgba(76, 175, 80, 0.2)",
  },
  pendingBadge: {
    backgroundColor: "rgba(255, 193, 7, 0.2)",
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },
  sentText: {
    color: "#4CAF50",
  },
  pendingText: {
    color: "#FFC107",
  },
  reportDescription: {
    color: "#ccc",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  reportFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  photosPreview: {
    flexDirection: "row",
    alignItems: "center",
  },
  previewImage: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "#1a1a2e",
  },
  morePhotos: {
    backgroundColor: "#333",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -15,
  },
  morePhotosText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "bold",
  },
  photoCount: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  photoCountText: {
    color: "#888",
    fontSize: 12,
  },
});
