// IMPORTS
import React, { useEffect, useState, useCallback, useMemo } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  RefreshControl,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  User,
} from "firebase/auth";
import { collection, getDocs, addDoc } from "firebase/firestore";
import { auth, db } from "../firebaseConfig";

// TYPE DEFINITIONS
interface Mahasiswa {
  id: string;
  nama: string;
  nim: string;
  jurusan: string;
  angkatan: number;
}

// COMPONENT
export default function App() {
  // STATE Auth & Form
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRegisterMode, setIsRegisterMode] = useState<boolean>(false);

  // STATE Data mahasiswa & UI
  const [mahasiswa, setMahasiswa] = useState<Mahasiswa[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [isAddMode, setIsAddMode] = useState<boolean>(false);
  const [inputNama, setInputNama] = useState("");
  const [inputNim, setInputNim] = useState("");
  const [inputJurusan, setInputJurusan] = useState("");
  const [inputAngkatan, setInputAngkatan] = useState("");

  // STATE Sorting
  const [sortType, setSortType] = useState<
    "default" | "name_asc" | "angkatan_oldest"
  >("default");

  const USER_STORAGE_KEY = "@user_session";

  // EFFECT: Cek session dan auth state
  useEffect(() => {
    const checkLoginStatus = async () => {
      try {
        const jsonValue = await AsyncStorage.getItem(USER_STORAGE_KEY);
        if (jsonValue != null) setUser(JSON.parse(jsonValue));
      } catch (e) {
        console.error("Gagal memuat sesi login", e);
      } finally {
        setLoading(false);
      }
    };
    checkLoginStatus();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        saveUserSession(currentUser);
      } else {
        setUser(null);
        removeUserSession();
      }
    });
    return () => unsubscribe();
  }, []);

  // EFFECT: Fetch otomatis setelah login
  useEffect(() => {
    if (user) fetchDataMahasiswa();
    else setMahasiswa([]);
  }, [user]);

  // HELPERS: Session storage
  const saveUserSession = async (value: User) => {
    try {
      await AsyncStorage.setItem(
        USER_STORAGE_KEY,
        JSON.stringify({ uid: value.uid, email: value.email })
      );
    } catch (e) {
      console.error("Storage Error", e);
    }
  };
  const removeUserSession = async () => {
    try {
      await AsyncStorage.removeItem(USER_STORAGE_KEY);
    } catch (e) {
      console.error("Storage Error", e);
    }
  };

  // AUTH: Register / Login / Logout
  const handleAuthAction = async () => {
    if (!email || !password) {
      Alert.alert("Perhatian", "Email dan Password wajib diisi");
      return;
    }
    try {
      if (isRegisterMode) {
        await createUserWithEmailAndPassword(auth, email, password);
        await signOut(auth);
        Alert.alert("Sukses", "Akun berhasil dibuat! Silakan login.");
        setIsRegisterMode(false);
        setEmail("");
        setPassword("");
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (error: any) {
      Alert.alert("Gagal", error.message);
    }
  };
  const handleLogout = async () => {
    try {
      await signOut(auth);
      setMahasiswa([]);
      setEmail("");
      setPassword("");
      setUser(null);
    } catch (error) {
      console.error(error);
    }
  };

  // FIRESTORE: Fetch & Add
  const fetchDataMahasiswa = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "mahasiswa"));
      const dataList: Mahasiswa[] = querySnapshot.docs.map((doc) => {
        const data: any = doc.data();
        const angkatanNum = data.angkatan ? Number(data.angkatan) : 0;
        return {
          id: doc.id,
          nama: data.nama || "Tanpa Nama",
          nim: data.nim || "-",
          jurusan: data.jurusan || "-",
          angkatan: isNaN(angkatanNum) ? 0 : angkatanNum,
        };
      });
      setMahasiswa(dataList);
    } catch (error: any) {
      Alert.alert("Kesalahan", error.message);
    }
  };

  const handleAddData = async () => {
    if (!inputNama || !inputNim || !inputJurusan || !inputAngkatan) {
      Alert.alert("Perhatian", "Semua kolom wajib diisi!");
      return;
    }
    try {
      await addDoc(collection(db, "mahasiswa"), {
        nama: inputNama,
        nim: inputNim,
        jurusan: inputJurusan,
        angkatan: parseInt(inputAngkatan),
      });
      Alert.alert("Sukses", "Data mahasiswa berhasil ditambahkan!");
      setInputNama("");
      setInputNim("");
      setInputJurusan("");
      setInputAngkatan("");
      setIsAddMode(false);
      fetchDataMahasiswa();
    } catch (error: any) {
      Alert.alert("Gagal Simpan", error.message);
    }
  };

  // UI: Refresh
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchDataMahasiswa();
    setRefreshing(false);
  }, []);

  // SORTING: useMemo untuk performa
  const sortedData = useMemo(() => {
    const data = [...mahasiswa];
    if (sortType === "name_asc") {
      data.sort((a, b) =>
        a.nama.localeCompare(b.nama, undefined, { sensitivity: "base" })
      );
    } else if (sortType === "angkatan_oldest") {
      data.sort((a, b) => (a.angkatan || 0) - (b.angkatan || 0));
    }
    return data;
  }, [mahasiswa, sortType]);

  const showFilterOptions = () => {
    Alert.alert("Urutkan Data", "Pilih metode pengurutan:", [
      { text: "Batal", style: "cancel" },
      { text: "Abjad Nama (A - Z)", onPress: () => setSortType("name_asc") },
      {
        text: "Angkatan (Paling Lama)",
        onPress: () => setSortType("angkatan_oldest"),
      },
      {
        text: "Default (Urutan Server)",
        onPress: () => setSortType("default"),
      },
    ]);
  };

  // LOADING UI
  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#2563EB" />
      </View>
    );
  }

  // RENDER
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F3F4F6" />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        {user ? (
          <View style={styles.mainContainer}>
            {/* Header */}
            <View style={styles.headerBox}>
              <View>
                <Text style={styles.headerTitle}>Sistem Akademik</Text>
                <Text style={styles.headerSubtitle}>{user.email}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <TouchableOpacity
                  onPress={showFilterOptions}
                  style={[styles.iconBtn, { marginRight: 8 }]}
                >
                  <Ionicons name="filter" size={22} color="#4B5563" />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleLogout}
                  style={styles.logoutBtn}
                >
                  <Ionicons name="log-out-outline" size={24} color="#DC2626" />
                </TouchableOpacity>
              </View>
            </View>

            {/* Content */}
            {isAddMode ? (
              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 20 }}
              >
                <View style={styles.formCard}>
                  <View style={styles.formTitleContainer}>
                    <Ionicons name="create-outline" size={24} color="#1F2937" />
                    <Text style={styles.sectionTitle}>
                      Input Data Mahasiswa
                    </Text>
                  </View>

                  <Text style={styles.label}>Nama Lengkap</Text>
                  <TextInput
                    style={styles.input}
                    value={inputNama}
                    onChangeText={setInputNama}
                    placeholder="Masukkan nama lengkap"
                  />

                  <Text style={styles.label}>Nomor Induk (NIM)</Text>
                  <TextInput
                    style={styles.input}
                    value={inputNim}
                    onChangeText={setInputNim}
                    keyboardType="numeric"
                    placeholder="Masukkan NIM"
                  />

                  <Text style={styles.label}>Program Studi</Text>
                  <TextInput
                    style={styles.input}
                    value={inputJurusan}
                    onChangeText={setInputJurusan}
                    placeholder="Contoh: Teknik Informatika"
                  />

                  <Text style={styles.label}>Tahun Angkatan</Text>
                  <TextInput
                    style={styles.input}
                    value={inputAngkatan}
                    onChangeText={setInputAngkatan}
                    keyboardType="numeric"
                    placeholder="Contoh: 2023"
                  />

                  <View style={styles.btnRow}>
                    <TouchableOpacity
                      style={styles.btnCancel}
                      onPress={() => setIsAddMode(false)}
                    >
                      <Text style={styles.btnCancelText}>Batalkan</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.btnSave}
                      onPress={handleAddData}
                    >
                      <Text style={styles.btnSaveText}>Simpan Data</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </ScrollView>
            ) : (
              <View style={{ flex: 1 }}>
                <View style={styles.actionContainer}>
                  <TouchableOpacity
                    style={styles.btnAdd}
                    onPress={() => setIsAddMode(true)}
                  >
                    <Ionicons
                      name="add"
                      size={20}
                      color="white"
                      style={{ marginRight: 6 }}
                    />
                    <Text style={styles.btnAddText}>Tambah Data</Text>
                  </TouchableOpacity>
                </View>

                <FlatList
                  data={sortedData}
                  keyExtractor={(item) => item.id}
                  contentContainerStyle={{
                    paddingHorizontal: 20,
                    paddingBottom: 20,
                  }}
                  refreshControl={
                    <RefreshControl
                      refreshing={refreshing}
                      onRefresh={onRefresh}
                    />
                  }
                  renderItem={({ item }) => (
                    <View style={styles.card}>
                      <View style={styles.cardHeader}>
                        <View style={styles.headerIcon}>
                          <Ionicons name="person" size={16} color="#4B5563" />
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.nameText}>{item.nama}</Text>
                          <Text style={styles.nimText}>{item.nim}</Text>
                        </View>
                      </View>

                      <View style={styles.divider} />

                      <View style={styles.cardBody}>
                        <View style={styles.infoRow}>
                          <Ionicons
                            name="business-outline"
                            size={14}
                            color="#6B7280"
                          />
                          <Text style={styles.infoText}>{item.jurusan}</Text>
                        </View>
                        <View style={styles.infoRow}>
                          <Ionicons
                            name="calendar-outline"
                            size={14}
                            color="#6B7280"
                          />
                          <Text style={styles.infoText}>
                            {String(item.angkatan)}
                          </Text>
                        </View>
                      </View>
                    </View>
                  )}
                  ListEmptyComponent={
                    <View style={styles.emptyState}>
                      <Ionicons
                        name="folder-open-outline"
                        size={48}
                        color="#9CA3AF"
                      />
                      <Text style={styles.emptyText}>
                        Tidak ada data ditemukan.
                      </Text>
                    </View>
                  }
                />
              </View>
            )}
          </View>
        ) : (
          // Auth screen with requested title layout
          <ScrollView contentContainerStyle={styles.scrollCenter}>
            <View style={styles.authCard}>
              <View style={styles.logoContainer}>
                <Ionicons name="school-outline" size={40} color="#2563EB" />
              </View>

              <Text style={styles.authTitleMain}>
                Sistem Informasi Mahasiswa
              </Text>
              <Text style={styles.authTitleSub}>Universitas Diponegoro</Text>

              <Text style={styles.authSubtitle}>
                {isRegisterMode
                  ? "Pendaftaran Akun Baru"
                  : "Silakan Masuk ke Akun Anda"}
              </Text>

              <View style={styles.inputContainer}>
                <Ionicons
                  name="mail-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.authInput}
                  placeholder="Alamat Email"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              <View style={styles.inputContainer}>
                <Ionicons
                  name="lock-closed-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.authInput}
                  placeholder="Kata Sandi"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
              </View>

              <TouchableOpacity
                style={styles.btnPrimary}
                onPress={handleAuthAction}
              >
                <Text style={styles.btnPrimaryText}>
                  {isRegisterMode ? "Daftar Sekarang" : "Masuk"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setIsRegisterMode(!isRegisterMode);
                  setEmail("");
                  setPassword("");
                }}
                style={{ marginTop: 20, alignItems: "center" }}
              >
                <Text style={styles.linkText}>
                  {isRegisterMode
                    ? "Sudah memiliki akun? Masuk"
                    : "Belum memiliki akun? Daftar"}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// STYLES
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F3F4F6" },
  centerContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  scrollCenter: { flexGrow: 1, justifyContent: "center", padding: 20 },

  mainContainer: { flex: 1 },
  headerBox: {
    backgroundColor: "white",
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerTitle: { fontSize: 16, fontWeight: "700", color: "#111827" },
  headerSubtitle: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  iconBtn: { padding: 8, borderRadius: 8, backgroundColor: "#F3F4F6" },
  logoutBtn: { padding: 8, borderRadius: 8, backgroundColor: "#FEF2F2" },

  actionContainer: { paddingHorizontal: 20, paddingVertical: 12 },
  btnAdd: {
    backgroundColor: "#2563EB",
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    shadowColor: "#2563EB",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
  btnAddText: { color: "white", fontWeight: "600", fontSize: 13 },

  card: {
    backgroundColor: "white",
    borderRadius: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    padding: 16,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 12,
  },
  nameText: { fontSize: 16, fontWeight: "600", color: "#1F2937" },
  nimText: { fontSize: 13, color: "#6B7280" },
  divider: { height: 1, backgroundColor: "#F3F4F6", marginBottom: 12 },
  cardBody: { flexDirection: "row" },
  infoRow: { flexDirection: "row", alignItems: "center", marginRight: 20 },
  infoText: { fontSize: 13, color: "#4B5563" },

  formCard: {
    backgroundColor: "white",
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  formTitleContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  sectionTitle: { fontSize: 16, fontWeight: "700", color: "#1F2937" },
  label: { fontSize: 13, fontWeight: "600", marginBottom: 6, color: "#374151" },
  input: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 6,
    padding: 10,
    marginBottom: 16,
    fontSize: 14,
    backgroundColor: "#F9FAFB",
    color: "#1F2937",
  },
  btnRow: { flexDirection: "row", marginTop: 8 },
  btnSave: {
    flex: 1,
    backgroundColor: "#059669",
    padding: 12,
    borderRadius: 6,
    alignItems: "center",
  },
  btnSaveText: { color: "white", fontWeight: "600", fontSize: 14 },
  btnCancel: {
    flex: 1,
    backgroundColor: "white",
    padding: 12,
    borderRadius: 6,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  btnCancelText: { color: "#4B5563", fontWeight: "600", fontSize: 14 },

  authCard: {
    backgroundColor: "white",
    padding: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  logoContainer: {
    alignSelf: "center",
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#EFF6FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },

  authTitleMain: {
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
    color: "#111827",
  },
  authTitleSub: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
    color: "#374151",
    marginBottom: 6,
  },

  authSubtitle: {
    fontSize: 13,
    textAlign: "center",
    color: "#6B7280",
    marginBottom: 12,
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    marginBottom: 16,
    backgroundColor: "#FAFAFA",
    paddingHorizontal: 12,
  },
  inputIcon: { marginRight: 10 },
  authInput: { flex: 1, paddingVertical: 12, fontSize: 14, color: "#1F2937" },
  btnPrimary: {
    backgroundColor: "#2563EB",
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 8,
  },
  btnPrimaryText: { color: "white", fontWeight: "600", fontSize: 15 },
  linkText: { color: "#2563EB", fontWeight: "500", fontSize: 13 },

  emptyState: { alignItems: "center", marginTop: 40 },
  emptyText: { color: "#9CA3AF", marginTop: 10, fontSize: 14 },
});
