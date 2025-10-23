// (นี่คือเนื้อหาทั้งหมดของไฟล์ public/auth.js)

(async function() {
    const API_URL = "/api"; 

    try {
        const response = await fetch(`${API_URL}/check-session`);

        if (!response.ok) {
            // ถ้า Error (401) = ยังไม่ Login
            throw new Error('Not authenticated');
        }
        
        // ถ้า OK (200) = Login แล้ว
        const result = await response.json();
        
        console.log('ยินดีต้อนรับ,', result.user.name);

        // --- (เพิ่มใหม่) อัปเดต Navbar ---
        // ค้นหาลิงก์โปรไฟล์ที่เราใส่ ID ไว้
        const profileLink = document.getElementById('profile-link');
        
        if (profileLink) {
            // เปลี่ยนข้อความ "โปรไฟล์" เป็น "สวัสดี, [ชื่อ]"
            profileLink.textContent = `สวัสดี, ${result.user.name}`;
        }
        // --- จบส่วนอัปเดต Navbar ---

    } catch (err) {
        // ถ้าไม่ผ่าน (ยังไม่ Login)
        console.error(err.message);
        alert('กรุณาเข้าสู่ระบบก่อน');
        // เด้งกลับไปหน้า Login
        window.location.href = '/authentication.html';
    }
})();