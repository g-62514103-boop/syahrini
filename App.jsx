import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Users, UserCheck, UserX, Search, QrCode, 
  AlertTriangle, Mail, Plus, Upload, Zap, 
  Trash2, Edit, MessageCircle, Calendar, X, Loader2,
  ChevronLeft, ChevronRight, FileSpreadsheet, CheckCircle, Send, Save, Cloud, BarChart2, TrendingUp
} from 'lucide-react';

// Firebase Imports
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { 
  getFirestore, collection, doc, setDoc, updateDoc, 
  deleteDoc, onSnapshot, writeBatch, query, getDocs
} from 'firebase/firestore';

// --- FIREBASE SETUP ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';

// --- DATA GENERATION HELPER ---
const generateStudentData = (count) => {
  const generated = [];
  const classes = ["5 Alpha", "5 Beta", "5 Gamma", "4 Alpha", "4 Beta"];
  
  for (let i = 0; i < count; i++) {
    const id = 1001 + i;
    generated.push({
      id: id,
      name: `PELAJAR DEMO #${id}`,
      guardian: `WARIS ${id}`,
      phone: `601${Math.floor(Math.random() * 90000000 + 10000000)}`,
      class: classes[Math.floor(Math.random() * classes.length)],
    });
  }
  return generated;
};

const StatCard = ({ label, value, subLabel, color }) => (
  <div className={`flex flex-col items-center justify-center p-4 rounded-xl border shadow-sm ${color} min-w-[140px] flex-1`}>
    <span className="text-3xl font-bold text-slate-800">{value}</span>
    <span className="text-xs font-semibold text-slate-500 uppercase mt-1 tracking-wider text-center">{label}</span>
    {subLabel && <span className="text-[10px] text-slate-400 mt-0.5">{subLabel}</span>}
  </div>
);

const NotificationToast = ({ message, onClose }) => (
  <div className="fixed bottom-4 right-4 bg-slate-900 text-white px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 animate-in slide-in-from-bottom-5 z-50 max-w-sm">
    <div className="bg-green-500 rounded-full p-1">
      <CheckCircle size={16} className="text-white" />
    </div>
    <div className="flex-1 text-sm font-medium">{message}</div>
    <button onClick={onClose} className="text-slate-400 hover:text-white">
      <X size={16} />
    </button>
  </div>
);

export default function App() {
  // --- STATE ---
  const [user, setUser] = useState(null);
  
  // Data State
  const [studentsProfile, setStudentsProfile] = useState([]); 
  const [dailyAttendance, setDailyAttendance] = useState({}); 
  
  // UI State
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]); 
  
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [isScanning, setIsScanning] = useState(false);
  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [lastScanned, setLastScanned] = useState(null);
  const [autoNotify, setAutoNotify] = useState(false); 
  const [notification, setNotification] = useState(null); 
  const [editingStudent, setEditingStudent] = useState(null);
  const [showAnalysis, setShowAnalysis] = useState(false);
  
  const inputRef = useRef(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 50;

  // --- 1. AUTH ---
  useEffect(() => {
    const initAuth = async () => {
      if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
        await signInWithCustomToken(auth, __initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  // --- 2. FETCH MASTER PROFILES ---
  useEffect(() => {
    if (!user) return;
    const studentsRef = collection(db, 'artifacts', appId, 'users', user.uid, 'students');
    const unsubscribe = onSnapshot(studentsRef, (snapshot) => {
      const loadedProfiles = snapshot.docs.map(doc => ({ id: parseInt(doc.id), ...doc.data() }));
      loadedProfiles.sort((a, b) => a.id - b.id);
      setStudentsProfile(loadedProfiles);
      setLoading(false);
    }, (err) => console.error(err));
    return () => unsubscribe();
  }, [user]);

  // --- 3. FETCH ATTENDANCE ---
  useEffect(() => {
    if (!user || !selectedDate) return;
    const dateDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'attendance_records', selectedDate);
    const unsubscribe = onSnapshot(dateDocRef, (docSnap) => {
      if (docSnap.exists()) {
        setDailyAttendance(docSnap.data().records || {});
      } else {
        setDailyAttendance({});
      }
    });
    return () => unsubscribe();
  }, [user, selectedDate]);

  // --- SCANNER SCRIPT ---
  useEffect(() => {
    const scriptId = "html5-qrcode-script";
    if (!document.getElementById(scriptId)) {
        const script = document.createElement("script");
        script.id = scriptId;
        script.src = "https://unpkg.com/html5-qrcode";
        script.async = true;
        script.onload = () => setScriptLoaded(true);
        document.body.appendChild(script);
    } else {
        setScriptLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (inputRef.current && !editingStudent && !showAnalysis) inputRef.current.focus();
  }, [editingStudent, loading, showAnalysis, selectedDate]);

  useEffect(() => {
    if (notification) {
      const timer = setTimeout(() => setNotification(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [notification]);

  // --- MERGE DATA ---
  const combinedStudents = useMemo(() => {
    return studentsProfile.map(student => {
        const attendance = dailyAttendance[student.id] || {};
        return {
            ...student,
            status: attendance.status || "Belum Hadir",
            time: attendance.time || null
        };
    });
  }, [studentsProfile, dailyAttendance]);

  // --- STATS ---
  const totalStudents = combinedStudents.length;
  const presentCount = combinedStudents.filter(s => s.status === 'Hadir').length;
  const absentCount = combinedStudents.filter(s => s.status === 'Belum Hadir' || s.status === 'Tidak Hadir').length;

  // --- FILTER ---
  const filteredStudents = useMemo(() => {
    return combinedStudents.filter(student => {
      const statusMatch = 
        filterStatus === "Semua" ? true :
        filterStatus === "Hadir" ? student.status === "Hadir" :
        filterStatus === "Tidak Hadir" ? student.status !== "Hadir" : true;

      const searchMatch = student.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          student.id.toString().includes(searchTerm);
      return statusMatch && searchMatch;
    });
  }, [combinedStudents, filterStatus, searchTerm]);

  const totalPages = Math.ceil(filteredStudents.length / itemsPerPage);
  const displayedStudents = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredStudents.slice(start, start + itemsPerPage);
  }, [currentPage, filteredStudents]);

  useEffect(() => setCurrentPage(1), [filterStatus, searchTerm, selectedDate]);

  // --- ANALYSIS ---
  const analysisData = useMemo(() => {
    const stats = {};
    combinedStudents.forEach(s => {
        const className = s.class || "Lain-lain";
        if (!stats[className]) stats[className] = { total: 0, present: 0 };
        stats[className].total += 1;
        if (s.status === 'Hadir') stats[className].present += 1;
    });
    return Object.entries(stats).map(([className, data]) => ({
        className, ...data,
        percentage: data.total > 0 ? (data.present / data.total) * 100 : 0
    })).sort((a, b) => b.percentage - a.percentage);
  }, [combinedStudents]);
  
  const overallPercentage = totalStudents > 0 ? ((presentCount / totalStudents) * 100).toFixed(1) : "0.0";

  // --- ACTIONS ---
  const handleBulkImport = async () => {
    if (!user) return;
    const choice = confirm(`PILIHAN IMPORT:\n\nOK = Import Profil Pelajar (Master List)\nCancel = Import Data Kehadiran Palsu untuk tarikh ${selectedDate}`);
    setLoading(true);
    const batch = writeBatch(db);

    if (choice) {
        const demoData = generateStudentData(50);
        demoData.forEach(student => {
            const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'students', student.id.toString());
            batch.set(docRef, student);
        });
        setNotification("Profil pelajar berjaya diimport.");
    } else {
        const records = {};
        studentsProfile.forEach(student => {
            if (Math.random() > 0.3) {
                 records[student.id] = { status: 'Hadir', time: `07:${Math.floor(Math.random() * 59).toString().padStart(2, '0')}` };
            }
        });
        const dateRef = doc(db, 'artifacts', appId, 'users', user.uid, 'attendance_records', selectedDate);
        batch.set(dateRef, { records: records }, { merge: true });
        setNotification(`Data kehadiran untuk ${selectedDate} dijana.`);
    }
    try { await batch.commit(); } catch (e) { console.error(e); alert("Gagal import"); }
    setLoading(false);
  };

  const handleClearDatabase = async () => {
    if (!user || !confirm("AMARAN: Ini akan memadam SEMUA profil pelajar dan rekod. Pasti?")) return;
    setLoading(true);
    alert("Sila padam rekod secara manual atau hubungi admin.");
    setLoading(false);
  };

  const handleDeleteStudent = async (id) => {
    if (!user || !confirm("Padam profil pelajar ini?")) return;
    await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'students', id.toString()));
    setNotification("Profil dipadam.");
  };

  const handleSaveStudent = async (e) => {
    e.preventDefault();
    if (editingStudent && user) {
      await updateDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'students', editingStudent.id.toString()), {
        name: editingStudent.name, guardian: editingStudent.guardian, phone: editingStudent.phone
      });
      setEditingStudent(null);
      setNotification("Profil dikemaskini.");
    }
  };

  const handleAttendance = async (id) => {
    if (!user) return false;
    const now = new Date().toLocaleTimeString('en-US', { hour12: false });
    const student = studentsProfile.find(s => s.id === parseInt(id));

    if (student) {
        const dateRef = doc(db, 'artifacts', appId, 'users', user.uid, 'attendance_records', selectedDate);
        try {
            await setDoc(dateRef, { records: { [id]: { status: 'Hadir', time: now } } }, { merge: true });
            setLastScanned({ ...student, time: now, status: 'Hadir' });
            if (autoNotify) setNotification(`Notifikasi dihantar ke ${student.guardian}`);
            return true;
        } catch (e) {
            console.error(e);
            return false;
        }
    }
    return false;
  };

  const handleManualInput = (e) => {
    if (e.key === 'Enter') {
      const studentExists = studentsProfile.find(s => s.id === parseInt(barcodeInput));
      if (studentExists) {
          handleAttendance(barcodeInput);
          setBarcodeInput("");
          setTimeout(() => inputRef.current?.focus(), 100);
      } else {
          alert("ID Pelajar tidak dijumpai dalam Master List.");
          setBarcodeInput("");
      }
    }
  };

  const sendWhatsapp = (student, time) => {
    const message = `Makluman kehadiran: ${student.name} hadir pada ${selectedDate}, jam ${time}.`;
    window.open(`https://wa.me/${student.phone}?text=${encodeURIComponent(message)}`, '_blank');
  };

  const refocusScanner = () => {
    if (!editingStudent && !showAnalysis) inputRef.current?.focus();
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 pb-20">
      {notification && <NotificationToast message={notification} onClose={() => setNotification(null)} />}

      {/* Analysis Modal */}
      {showAnalysis && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 animate-in fade-in backdrop-blur-sm">
            <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]">
                <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center sticky top-0">
                    <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2">
                        <BarChart2 size={20} className="text-blue-600" /> Analisis: {selectedDate}
                    </h3>
                    <button onClick={() => setShowAnalysis(false)} className="text-slate-400 hover:text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-full p-1 transition-colors">
                        <X size={20} />
                    </button>
                </div>
                <div className="p-6 overflow-y-auto">
                    <div className="flex items-center justify-center mb-8 bg-blue-50 p-6 rounded-2xl border border-blue-100">
                        <div className="text-center">
                            <div className="text-5xl font-extrabold text-blue-600 mb-1">{overallPercentage}%</div>
                            <div className="text-sm font-semibold text-blue-400 uppercase tracking-wide">Peratus Kehadiran</div>
                            <div className="mt-2 text-sm text-slate-500 font-medium">{presentCount} Hadir / {totalStudents} Murid</div>
                        </div>
                    </div>
                    <h4 className="font-bold text-slate-700 mb-4 flex items-center gap-2 text-sm uppercase tracking-wide"><TrendingUp size={16} /> Pecahan Kelas</h4>
                    <div className="space-y-4">
                        {analysisData.map((item) => (
                            <div key={item.className} className="group">
                                <div className="flex justify-between text-sm mb-1.5 font-medium">
                                    <span className="text-slate-700">{item.className}</span>
                                    <span className="text-slate-500">
                                        <span className={item.percentage >= 90 ? "text-green-600 font-bold" : item.percentage >= 80 ? "text-blue-600" : "text-amber-600"}>{item.percentage.toFixed(1)}%</span> 
                                        <span className="text-xs text-slate-400 ml-1">({item.present}/{item.total})</span>
                                    </span>
                                </div>
                                <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                                    <div className={`h-3 rounded-full ${item.percentage >= 90 ? "bg-green-500" : item.percentage >= 80 ? "bg-blue-500" : item.percentage >= 50 ? "bg-yellow-500" : "bg-red-500"}`} style={{width: `${item.percentage}%`}}></div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="p-4 bg-slate-50 border-t border-slate-100 text-center">
                   <button onClick={() => setShowAnalysis(false)} className="px-6 py-2 bg-slate-200 text-slate-700 font-bold rounded-lg hover:bg-slate-300 transition-colors">Tutup</button>
                </div>
            </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingStudent && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4 animate-in fade-in backdrop-blur-sm">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200">
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-100 flex justify-between items-center">
              <h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><Edit size={18} /> Kemaskini Pelajar</h3>
              <button onClick={() => setEditingStudent(null)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveStudent} className="p-6 space-y-4">
              <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nama</label><input type="text" value={editingStudent.name} onChange={e => setEditingStudent({...editingStudent, name: e.target.value})} className="w-full px-3 py-2 border rounded-lg" required /></div>
              <div className="grid grid-cols-2 gap-4">
                 <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">ID</label><input type="text" value={editingStudent.id} disabled className="w-full px-3 py-2 border bg-slate-100 rounded-lg" /></div>
                 <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Kelas</label><input type="text" value={editingStudent.class} disabled className="w-full px-3 py-2 border bg-slate-100 rounded-lg" /></div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Waris</label><input type="text" value={editingStudent.guardian} onChange={e => setEditingStudent({...editingStudent, guardian: e.target.value})} className="w-full px-3 py-2 border rounded-lg" /></div>
                <div><label className="block text-xs font-bold text-slate-500 uppercase mb-1">Telefon</label><input type="text" value={editingStudent.phone} onChange={e => setEditingStudent({...editingStudent, phone: e.target.value})} className="w-full px-3 py-2 border rounded-lg" /></div>
              </div>
              <div className="pt-4 flex gap-3 justify-end border-t mt-4">
                <button type="button" onClick={() => setEditingStudent(null)} className="px-4 py-2 text-slate-600">Batal</button>
                <button type="submit" className="px-5 py-2 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white"><QrCode size={24} /></div>
            <div>
              <h1 className="font-bold text-lg leading-tight flex items-center gap-2">SmartAttendance {loading ? <Loader2 size={16} className="animate-spin text-blue-500" /> : <Cloud size={16} className="text-green-500" />}</h1>
              <p className="text-xs text-slate-500">{loading ? "Menyambung..." : "Online Database"}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200">
              <Calendar size={14} className="text-slate-500" />
              <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="bg-transparent border-none text-sm font-bold text-slate-700 focus:outline-none w-32 cursor-pointer" />
            </div>
            
            {/* Butang ANALISIS - Pastikan butang Senarai TIADA DI SINI */}
            <button onClick={() => setShowAnalysis(true)} className="flex items-center gap-2 bg-blue-50 border border-blue-200 text-blue-600 px-3 py-2 rounded-lg text-sm font-bold shadow-sm hover:bg-blue-100 hover:text-blue-700 transition-colors">
                <BarChart2 size={16} /> Analisis
            </button>

            <button onClick={() => setIsScanning(!isScanning)} className={`flex items-center gap-2 border px-4 py-2 rounded-lg text-sm font-semibold shadow-sm ${isScanning ? 'bg-red-50 text-red-600 border-red-200' : 'bg-white text-slate-700 border-slate-200'}`}>{isScanning ? <><X size={16} /> Tutup</> : <><QrCode size={16} /> Scan</>}</button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 mt-6">
        {isScanning && (
          <div className="mb-6 bg-white p-4 rounded-xl border border-slate-200 shadow-sm animate-in fade-in slide-in-from-top-4">
            <div className="text-center mb-2 font-bold text-slate-700">Imbas Kod Murid</div>
            {!scriptLoaded ? <div className="p-8 text-center text-slate-400"><Loader2 className="animate-spin mx-auto mb-2" />Memuatkan...</div> : <div id="reader" className="w-full max-w-sm mx-auto overflow-hidden rounded-lg bg-slate-100"></div>}
          </div>
        )}
        
        <div className="flex flex-col lg:flex-row gap-4 mb-6">
          <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatCard label="Jumlah Pelajar" value={totalStudents} color="bg-white" />
            <StatCard label="Hadir" subLabel={`(${selectedDate})`} value={presentCount} color="bg-green-50 border-green-100" />
            <StatCard label="Tidak Hadir" value={absentCount} color="bg-red-50 border-red-100" />
          </div>
          <div className="grid grid-cols-2 gap-2 lg:w-48">
            <button onClick={handleBulkImport} className="col-span-2 bg-slate-700 text-white p-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-600" disabled={loading}><FileSpreadsheet size={14} /> Import / Jana Data</button>
            <button className="bg-blue-600 text-white p-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1"><Plus size={14} /> Nama</button>
            <button className="bg-slate-200 text-slate-600 p-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1 hover:bg-slate-300"><Upload size={14} /> CSV</button>
          </div>
        </div>

        <div onClick={refocusScanner} className="bg-slate-900 rounded-xl p-6 mb-8 border border-slate-800 shadow-lg cursor-text group relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row gap-6 items-center">
            <div className="flex-1 w-full">
               <div className="flex justify-between items-start mb-2">
                 <div className="text-emerald-400 font-bold text-sm flex items-center gap-2 uppercase tracking-wider animate-pulse"><div className="w-2 h-2 rounded-full bg-emerald-400"></div> Sedia untuk imbas: {selectedDate}</div>
                 <button onClick={(e) => { e.stopPropagation(); setAutoNotify(!autoNotify); }} className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold border transition-all ${autoNotify ? 'bg-green-600 text-white border-green-500' : 'bg-slate-800 text-slate-400 border-slate-600'}`}>Auto WA {autoNotify ? 'ON' : 'OFF'}</button>
               </div>
               <input ref={inputRef} type="text" value={barcodeInput} onChange={(e) => setBarcodeInput(e.target.value)} onKeyDown={handleManualInput} autoFocus={!editingStudent && !showAnalysis} placeholder="Imbas kod di sini..." className="w-full bg-slate-800/50 text-white text-2xl font-mono placeholder:text-slate-600 border-b-2 border-slate-600 focus:border-emerald-500 focus:outline-none py-2 transition-all" />
            </div>
            {lastScanned && (
              <div className="w-full md:w-auto min-w-[300px] bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-4 animate-in fade-in slide-in-from-right">
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-8 h-8 rounded-full bg-emerald-500 text-slate-900 flex items-center justify-center"><CheckCircle size={18} /></div>
                  <div><span className="text-emerald-400 text-xs font-bold uppercase">Berjaya Diimbas</span><div className="text-white font-mono text-sm leading-none">{lastScanned.time}</div></div>
                </div>
                <h3 className="text-white font-bold text-lg truncate max-w-[250px]">{lastScanned.name}</h3>
                <p className="text-slate-400 text-sm">ID: {lastScanned.id}</p>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row justify-between items-end md:items-center mb-4 gap-4">
          <div className="flex bg-slate-200 p-1 rounded-lg">
            {[{ label: 'Semua' }, { label: 'Hadir' }, { label: 'Tidak Hadir' }].map((tab) => (
              <button key={tab.label} onClick={() => setFilterStatus(tab.label)} className={`px-4 py-1.5 text-xs font-bold rounded-md ${filterStatus === tab.label ? "bg-white text-slate-900 shadow-sm" : "text-slate-500"}`}>{tab.label}</button>
            ))}
          </div>
          <div className="flex gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input type="text" placeholder="Cari ID atau Nama..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-9 pr-4 py-2 bg-white border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500" />
            </div>
            <button onClick={handleClearDatabase} className="bg-red-50 text-red-600 px-3 py-2 rounded-lg border border-red-100 hover:bg-red-100 flex items-center gap-2 text-xs font-bold transition-colors" title="Padam Semua"><Trash2 size={14} /> <span className="hidden sm:inline">Padam DB</span></button>
          </div>
        </div>

        <div className="grid grid-cols-12 gap-4 px-4 py-2 text-xs font-bold text-slate-400 uppercase tracking-wider">
          <div className="col-span-1">No</div>
          <div className="col-span-6 md:col-span-5">Nama Pelajar</div>
          <div className="col-span-2 hidden md:block text-center">Masa</div>
          <div className="col-span-2 text-center">Status</div>
          <div className="col-span-3 md:col-span-2 text-right">Tindakan</div>
        </div>

        <div className="space-y-3">
          {loading ? (
             <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300 flex flex-col items-center"><Loader2 className="animate-spin text-slate-400 mb-2" size={24} /><p className="text-slate-500 font-medium">Memuatkan data dari Cloud...</p></div>
          ) : displayedStudents.map((student, index) => (
            <div key={student.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:grid md:grid-cols-12 gap-4 items-center group hover:border-blue-300 transition-colors">
              <div className="hidden md:block col-span-1 text-slate-400 font-bold text-sm pl-2">{(currentPage - 1) * itemsPerPage + index + 1}</div>
              <div className="col-span-12 md:col-span-5 w-full">
                <div className="flex justify-between md:hidden mb-2"><span className="text-slate-400 font-bold">#{(currentPage - 1) * itemsPerPage + index + 1}</span><span className={`text-xs font-bold px-2 py-0.5 rounded-full ${student.status === 'Hadir' ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>{student.status}</span></div>
                <h3 className="font-bold text-slate-800 text-sm md:text-base">{student.name}</h3>
                <div className="mt-1 space-y-0.5"><p className="text-[11px] text-slate-500 font-medium">ID: {student.id}</p><p className="text-[11px] text-slate-500">Waris: <span className="font-semibold text-slate-700">{student.guardian}</span> / {student.phone}</p></div>
              </div>
              <div className="col-span-2 hidden md:flex justify-center text-sm font-mono text-slate-600">{student.time || "-"}</div>
              <div className="col-span-2 hidden md:flex justify-center">{student.status === 'Hadir' ? <div className="w-8 h-8 rounded-full bg-green-100 text-green-600 flex items-center justify-center"><UserCheck size={18} /></div> : <div className="w-8 h-8 rounded-full bg-slate-100 text-slate-300 border-2 border-slate-200 flex items-center justify-center"></div>}</div>
              <div className="col-span-12 md:col-span-2 flex justify-end gap-2 w-full md:w-auto mt-2 md:mt-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100">
                 {student.status !== 'Hadir' && <button onClick={() => handleAttendance(student.id)} className="bg-green-600 text-white p-2 rounded-lg hover:bg-green-700 font-bold text-xs">Hadir</button>}
                 <button onClick={() => sendWhatsapp(student, student.time || "Sekarang")} className="p-2 text-slate-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-colors"><MessageCircle size={16} /></button>
                 <button onClick={() => setEditingStudent(student)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg"><Edit size={16} /></button>
                 <button onClick={() => handleDeleteStudent(student.id)} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
              </div>
            </div>
          ))}
          {filteredStudents.length === 0 && !loading && <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300"><p className="text-slate-500 font-medium">Tiada data dijumpai. Tekan 'Import / Jana Data' untuk bermula.</p></div>}
        </div>
        
        {totalPages > 1 && (
          <div className="flex justify-between items-center mt-6 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
            <span className="text-sm text-slate-500 font-medium">Halaman {currentPage} dari {totalPages} ({filteredStudents.length} Pelajar)</span>
            <div className="flex gap-2">
              <button disabled={currentPage === 1} onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))} className="p-2 border rounded-lg hover:bg-slate-50 disabled:opacity-50"><ChevronLeft size={20} /></button>
              <button disabled={currentPage === totalPages} onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))} className="p-2 border rounded-lg hover:bg-slate-50 disabled:opacity-50"><ChevronRight size={20} /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}