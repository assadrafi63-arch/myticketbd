// ==========================================
// 1. FIREBASE CONFIGURATION
// ==========================================
const firebaseConfig = {
  apiKey: "AIzaSyCwTmHzcGuS-TPfm9Q1hLL_FaANGb7Xw0g",
  authDomain: "myticketbd.firebaseapp.com",
  projectId: "myticketbd",
  storageBucket: "myticketbd.firebasestorage.app",
  messagingSenderId: "805180115188",
  appId: "1:805180115188:web:2b2ce01b4410c0247bf6a1",
  measurementId: "G-XVQ2TQLNJY"
};

let db = null;
try {
  if (typeof firebase !== "undefined" && firebaseConfig.apiKey !== "YOUR_API_KEY") {
    firebase.initializeApp(firebaseConfig);
    db = firebase.firestore();
    console.log("Firebase Firestore Connected!");
  }
} catch (e) {
  console.warn("Running in Local+Cloud Fallback Mode:", e);
}

// ==========================================
// 2. REAL BANGLADESHI NUMBER & OPERATOR CHECK
// ==========================================
function validateBDPhone(phone) {
  const bdRegex = /^01[3-9]\d{8}$/;
  if (!bdRegex.test(phone)) {
    return { valid: false, operator: null };
  }
  const prefix = phone.substring(0, 3);
  const operators = {
    "013": "Grameenphone (Skitto)",
    "017": "Grameenphone",
    "014": "Banglalink",
    "019": "Banglalink",
    "015": "Teletalk",
    "016": "Airtel",
    "018": "Robi"
  };
  return { valid: true, operator: operators[prefix] || "BD Mobile" };
}

// ==========================================
// 3. NAVBAR USER SESSION RENDER
// ==========================================
function getCurrentUser() {
  return JSON.parse(localStorage.getItem("swift_user") || "null");
}

function logoutUser() {
  localStorage.removeItem("swift_user");
  window.location.href = "login.html";
}

function updateNavbar() {
  const navAuth = document.getElementById("nav-auth-area");
  if (!navAuth) return;
  const user = getCurrentUser();
  if (user) {
    navAuth.innerHTML = `
      <span class="user-badge">${user.name} (${user.phone})</span>
      <button class="btn btn-danger" onclick="logoutUser()">Logout</button>
    `;
  } else {
    navAuth.innerHTML = `<a href="login.html" class="btn" style="padding:7px 14px;">Sign In / Up</a>`;
  }
}

document.addEventListener("DOMContentLoaded", updateNavbar);

// ==========================================
// 4. SCHEDULES DATA (BUS, TRAIN, AIR)
// ==========================================
const SCHEDULES = [
  { id: "BUS-101", type: "Bus", name: "Green Line Express (AC)", from: "Dhaka", to: "Chattogram", time: "08:30 AM", price: 1100 },
  { id: "BUS-102", type: "Bus", name: "Hanif Enterprise (Non-AC)", from: "Dhaka", to: "Cox's Bazar", time: "10:00 PM", price: 950 },
  { id: "BUS-103", type: "Bus", name: "Shohagh Elite Sleeper", from: "Chattogram", to: "Dhaka", time: "11:15 PM", price: 1400 },
  { id: "TRN-201", type: "Train", name: "Suborno Express (Snigdha)", from: "Chattogram", to: "Dhaka", time: "07:00 AM", price: 750 },
  { id: "TRN-202", type: "Train", name: "Sonar Bangla Express", from: "Dhaka", to: "Chattogram", time: "05:00 PM", price: 850 },
  { id: "TRN-203", type: "Train", name: "Cox's Bazar Express", from: "Dhaka", to: "Cox's Bazar", time: "10:30 PM", price: 1050 },
  { id: "AIR-301", type: "Air", name: "Biman Bangladesh Airlines", from: "Dhaka", to: "Cox's Bazar", time: "01:15 PM", price: 4800 },
  { id: "AIR-302", type: "Air", name: "US-Bangla Airlines", from: "Dhaka", to: "Chattogram", time: "04:40 PM", price: 4200 },
  { id: "AIR-303", type: "Air", name: "NOVOAIR Express", from: "Chattogram", to: "Cox's Bazar", time: "11:00 AM", price: 3500 }
];

// ==========================================
// 5. TICKETS & SEAT CONFLICT HELPERS
// ==========================================
function getAllTicketsLocal() {
  return JSON.parse(localStorage.getItem("swift_tickets") || "[]");
}

function saveAllTicketsLocal(list) {
  localStorage.setItem("swift_tickets", JSON.stringify(list));
}

function getBookedSeatsForSchedule(scheduleId, date) {
  const all = getAllTicketsLocal();
  const booked = new Set();
  all.forEach(function (t) {
    if (
      t &&
      t.status === "CONFIRMED" &&
      t.scheduleId === scheduleId &&
      t.date === date &&
      Array.isArray(t.seats)
    ) {
      t.seats.forEach(function (s) { booked.add(s); });
    }
  });
  return Array.from(booked);
}

async function updateTicketStatusEverywhere(ticketId, newStatus) {
  const all = getAllTicketsLocal();
  let updatedTicket = null;
  const nextList = all.map(function (t) {
    if (t.ticketId === ticketId) {
      updatedTicket = Object.assign({}, t, {
        status: newStatus,
        updatedAt: new Date().toLocaleString()
      });
      return updatedTicket;
    }
    return t;
  });
  saveAllTicketsLocal(nextList);

  if (db && updatedTicket) {
    try {
      await Promise.race([
        db.collection("bookings").doc(ticketId).update({
          status: newStatus,
          updatedAt: updatedTicket.updatedAt
        }),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(new Error("Firestore timeout")); }, 3000);
        })
      ]);
    } catch (err) {
      console.warn("Firestore status update fallback:", err);
    }
  }
  return updatedTicket;
}

async function saveUserToDB(userObj) {
  localStorage.setItem("swift_user", JSON.stringify(userObj));
  let users = JSON.parse(localStorage.getItem("swift_all_users") || "[]");
  users = users.filter(function (u) { return u.phone !== userObj.phone; });
  users.push(userObj);
  localStorage.setItem("swift_all_users", JSON.stringify(users));

  if (db) {
    try {
      await Promise.race([
        db.collection("users").doc(userObj.phone).set(userObj),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(new Error("Firestore timeout")); }, 3000);
        })
      ]);
    } catch (err) {
      console.warn("Firestore user save fallback:", err);
    }
  }
}

async function saveTicketToDB(ticketObj) {
  const tickets = getAllTicketsLocal();
  tickets.unshift(ticketObj);
  saveAllTicketsLocal(tickets);

  if (db) {
    try {
      await Promise.race([
        db.collection("bookings").doc(ticketObj.ticketId).set(ticketObj),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(new Error("Firestore timeout")); }, 3000);
        })
      ]);
    } catch (err) {
      console.warn("Firestore ticket save fallback:", err);
    }
  }
}

async function fetchUserTickets(phone) {
  const localTickets = getAllTicketsLocal().filter(function (t) { return t.phone === phone; });
  if (db) {
    try {
      const snap = await Promise.race([
        db.collection("bookings").where("phone", "==", phone).get(),
        new Promise(function (_, reject) {
          setTimeout(function () { reject(new Error("Firestore timeout")); }, 3000);
        })
      ]);
      if (snap && !snap.empty) {
        const cloudList = snap.docs.map(function (doc) { return doc.data(); });
        // Merge cloud & local keeping newest status
        const map = new Map();
        localTickets.forEach(function (item) { map.set(item.ticketId, item); });
        cloudList.forEach(function (item) { map.set(item.ticketId, item); });
        return Array.from(map.values());
      }
    } catch (err) {
      console.warn("Firestore read fallback:", err);
    }
  }
  return localTickets;
}
// ==========================================
// 6. FLOATING HELPLINE WIDGET (WHATSAPP, CALL, MESSENGER)
// ==========================================
(function initHelplineWidget() {
  const WHATSAPP_NUMBER = "8801848441784"; // 01848441784 with BD country code
  const CALL_NUMBER = "01337909883";
  const MESSENGER_URL = "https://m.me/SwiftTicketBD"; // Replace SwiftTicketBD with your FB username if needed

  const style = document.createElement("style");
  style.textContent = `
    .st-help-btn {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 9998;
      background: #0f172a;
      color: #fff;
      border: none;
      border-radius: 999px;
      padding: 12px 18px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.28);
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .st-help-panel {
      display: none;
      position: fixed;
      right: 20px;
      bottom: 74px;
      z-index: 9998;
      width: 270px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      box-shadow: 0 16px 38px rgba(15, 23, 42, 0.22);
      padding: 14px;
    }
    .st-help-panel.open {
      display: block;
    }
    .st-help-title {
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
      margin-bottom: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .st-help-link {
      display: flex;
      align-items: center;
      justify-content: space-between;
      text-decoration: none;
      padding: 10px 12px;
      border-radius: 9px;
      margin-bottom: 8px;
      font-size: 13.5px;
      font-weight: 700;
      color: #fff;
    }
    .st-help-link:last-child {
      margin-bottom: 0;
    }
    .st-wa { background: #16a34a; }
    .st-call { background: #2563eb; }
    .st-msg { background: #0084ff; }
    @media print {
      .st-help-btn, .st-help-panel { display: none !important; }
    }
  `;
  document.head.appendChild(style);

  function mountWidget() {
    if (document.getElementById("stHelplineBtn")) return;

    const btn = document.createElement("button");
    btn.id = "stHelplineBtn";
    btn.className = "st-help-btn";
    btn.type = "button";
    btn.innerHTML = "<span>Helpline</span>";

    const panel = document.createElement("div");
    panel.id = "stHelplinePanel";
    panel.className = "st-help-panel";
    panel.innerHTML = `
      <div class="st-help-title">
        <span>24/7 Support Desk</span>
        <span style="cursor:pointer; color:#64748b;" id="stHelpClose">&times;</span>
      </div>
      <a class="st-help-link st-wa" target="_blank" rel="noopener"
         href="https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent("Hello SwiftTicket BD Helpline, I need booking support.")}">
        <span>WhatsApp</span>
        <span>01848441784</span>
      </a>
      <a class="st-help-link st-call" href="tel:${CALL_NUMBER}">
        <span>Direct Call</span>
        <span>01337909883</span>
      </a>
      <a class="st-help-link st-msg" target="_blank" rel="noopener" href="${MESSENGER_URL}">
        <span>Messenger</span>
        <span>Chat Now</span>
      </a>
    `;

    btn.addEventListener("click", function () {
      panel.classList.toggle("open");
    });

    document.body.appendChild(btn);
    document.body.appendChild(panel);

    document.getElementById("stHelpClose").addEventListener("click", function () {
      panel.classList.remove("open");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountWidget);
  } else {
    mountWidget();
  }
})();
