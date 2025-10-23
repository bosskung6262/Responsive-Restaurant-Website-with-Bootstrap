require('dotenv').config();

const express = require('express');
const mysql = require('mysql2');
const session = require('express-session');
const bodyParser = require('body-parser');
const bcrypt = require('bcryptjs');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const port = 3001; 

const dbPool = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'iotshop',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER, 
        pass: process.env.EMAIL_PASS
    }
});

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(session({
    secret: 'my-super-secret-key-!@#$%^&*',
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 * 24 } 
}));
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/register', (req, res) => {
    const { email, Fullname, password, DOB, phone, address } = req.body;

    if (!email || !Fullname || !password) {
        return res.status(400).json({ error: 'กรุณากรอกข้อมูลให้ครบ' });
    }

    dbPool.query('SELECT email FROM Member WHERE email = ?', [email], async (err1, results) => {
        if (err1) {
            console.error('Register Error (Query 1):', err1);
            return res.status(500).json({ error: 'Server มีปัญหา' });
        }

        if (results.length > 0) {
            return res.status(409).json({ error: 'อีเมลนี้ถูกใช้งานแล้ว' });
        }

        try {
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password, salt);

            const newUser = {
                email, Fullname, password: hashedPassword,
                DOB: DOB || null, phone: phone || null, address: address || null
            };

            dbPool.query('INSERT INTO Member SET ?', newUser, (err2, insertResult) => {
                if (err2) {
                    console.error('Register Error (Query 2):', err2);
                    return res.status(500).json({ error: 'Server มีปัญหา' });
                }
                res.status(201).json({ message: 'สมัครสมาชิกสำเร็จ!' });
            });

        } catch (hashError) {
            console.error('Register Error (Bcrypt):', hashError);
            res.status(500).json({ error: 'Server มีปัญหา' });
        }
    });
});

app.post('/api/login', (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'กรุณากรอกอีเมลและรหัสผ่าน' });
    }

    dbPool.query('SELECT * FROM Member WHERE email = ?', [email], async (err1, users) => {
        if (err1) {
            console.error('Login Error (Query):', err1);
            return res.status(500).json({ error: 'Server มีปัญหา' });
        }

        if (users.length === 0) {
            return res.status(404).json({ error: 'ไม่พบอีเมลนี้ในระบบ' });
        }
        
        const user = users[0];

        try {
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(401).json({ error: 'รหัสผ่านไม่ถูกต้อง' });
            }

            req.session.user = {
                email: user.email,
                name: user.Fullname
            };
            
            res.json({ message: 'เข้าสู่ระบบสำเร็จ!', user: req.session.user });

        } catch (compareError) {
            console.error('Login Error (Bcrypt):', compareError);
            res.status(500).json({ error: 'Server มีปัญหา' });
        }
    });
});

app.post('/api/forgot-password', (req, res) => {
    const { email } = req.body;

    if (!email) {
        return res.status(400).json({ error: 'กรุณากรอกอีเมล' });
    }

    dbPool.query('SELECT email FROM Member WHERE email = ?', [email], async (err1, users) => {
        if (err1) {
            console.error('Forgot Pass Error (Query 1):', err1);
            return res.status(500).json({ error: 'Server มีปัญหา' });
        }

        if (users.length === 0) {
            console.log(`Forgot Password: อีเมล ${email} ไม่มีในระบบ`);
            return res.json({ message: 'หากอีเมลของคุณมีอยู่ในระบบ เราได้ส่งรหัสผ่านใหม่ให้แล้ว' });
        }

        try {
            const tempPassword = Math.random().toString(36).slice(-8);
            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(tempPassword, salt);

            dbPool.query('UPDATE Member SET password = ? WHERE email = ?', [hashedPassword, email], async (err2, updateResult) => {
                if (err2) {
                    console.error('Forgot Pass Error (Query 2):', err2);
                    return res.status(500).json({ error: 'Server มีปัญหา' });
                }

                const mailOptions = {
                    from: '"iOTShop Support" <no-reply@iotshop.com>',
                    to: email,
                    subject: 'รหัสผ่านชั่วคราวสำหรับ iOTShop',
                    text: `รหัสผ่านชั่วคราวของคุณคือ: ${tempPassword}`
                };

                const info = await transporter.sendMail(mailOptions);
                
                console.log(`อีเมลรหัสผ่านใหม่ถูกส่งไปที่ ${email} (รหัส: ${tempPassword})`);
                console.log('ดูอีเมลทดสอบได้ที่: %s', nodemailer.getTestMessageUrl(info)); 

                res.json({ message: 'หากอีเมลของคุณมีอยู่ในระบบ เราได้ส่งรหัสผ่านใหม่ให้แล้ว' });
            });

        } catch (error) {
            console.error('Forgot Pass Error (Bcrypt/Nodemailer):', error);
            res.status(500).json({ error: 'Server มีปัญหา' });
        }
    });
});

app.get('/api/check-session', (req, res) => {
    if (req.session.user) {
        res.json({ user: req.session.user });
    } else {
        res.status(401).json({ error: 'Not authenticated' });
    }
});

app.get('/api/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) {
            return res.status(500).json({ error: 'ออกจากระบบไม่สำเร็จ' });
        }
        res.clearCookie('connect.sid'); 
        res.redirect('/authentication.html'); 
    });
});

app.listen(port, () => {
    console.log(`🚀 Server เปิดแล้วที่ http://localhost:${port}`);
    console.log(`(เข้าหน้าเว็บได้ที่ http://localhost:${port})`);
});