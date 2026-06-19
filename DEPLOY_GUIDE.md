# คู่มือการติดตั้งและอิมพอร์ตขึ้น Cloudflare Pages & D1 Database

คู่มือฉบับนี้สรุปขั้นตอนการนำระบบ **Math Talent To-Do List & Kanban Board (Kanutsanun)** ขึ้นสู่ระบบ Cloud Hosting ของ **Cloudflare Pages** และเชื่อมต่อเข้ากับฐานข้อมูล **Cloudflare D1 (Serverless SQL Database)** เพื่อการจัดเก็บข้อมูลออนไลน์และการเข้าใช้งานร่วมกันอย่างมีประสิทธิภาพ

---

## 🏗️ โครงสร้างสถาปัตยกรรม
- **Frontend**: หน้าเว็บ HTML/CSS/JS (SPA) โหลดและทำงานฝั่งเบราว์เซอร์
- **Backend API**: Cloudflare Pages Functions (`functions/api/tasks.js`) ทำหน้าที่คอยรับส่งข้อมูลจากหลังบ้าน
- **Database**: Cloudflare D1 SQL Database เก็บข้อมูลสถานะงานและรายละเอียดงานทั้งหมด

---

## ⚡ วิธีที่ 1: ติดตั้งผ่าน Cloudflare Dashboard (แนะนำ 👍 - ไม่ต้องพิมพ์คอมมานด์ไลน์)

วิธีนี้เหมาะสำหรับการเซตอัปที่รวดเร็วและใช้ระบบ Git ในการอัปโหลดโค้ด:

### ขั้นตอนที่ 1: อัปโหลดโปรเจกต์ขึ้น GitHub
1. นำโฟลเดอร์ `d:\MathTalent\To-Do List` ไปทำเป็น Repository บน GitHub ของคุณ (เช่น `math-talent-todo`)
2. ดึงโลโก้และไฟล์ทั้งหมดขึ้น GitHub เพื่อใช้เป็นโค้ดตั้งต้น

### ขั้นตอนที่ 2: สร้างฐานข้อมูล Cloudflare D1
1. ล็อกอินเข้าสู่ [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. ที่เมนูด้านซ้าย เลือก **Workers & Pages** -> **D1** -> กดปุ่ม **Create database**
3. เลือก **Dashboard** -> ตั้งชื่อฐานข้อมูลว่า `math_talent_db` -> กด **Create**
4. หน้าจอจะแสดงหน้าของฐานข้อมูล D1 ที่เพิ่งสร้างขึ้น ให้ทำขั้นตอนถัดไปเพื่อนำเข้าข้อมูล

### ขั้นตอนที่ 3: นำโครงสร้างตารางและข้อมูลเริ่มต้นเข้า D1 (Import Schema & Seed)
1. ในหน้าฐานข้อมูล D1 บน Cloudflare ให้ไปที่แท็บ **Console**
2. **นำเข้าโครงสร้าง**: เปิดไฟล์ [schema.sql](schema.sql) ในคอมพิวเตอร์ของคุณ แล้วคัดลอกคำสั่ง SQL ทั้งหมดมาวางใน Console D1 จากนั้นกด **Execute**
3. **นำเข้าข้อมูลเริ่มต้น (จาก CSV)**: เปิดไฟล์ [seed.sql](seed.sql) แล้วคัดลอกคำสั่ง `INSERT` ทั้งหมดมาวางใน Console D1 จากนั้นกด **Execute**
   - *หมายเหตุ: หากต้องการนำเข้าข้อมูล CSV ตั้งต้นล่าสุด คุณสามารถเปิดหน้าเว็บบอร์ดเวอร์ชันที่รันบนคลาวด์แล้วกดปุ่ม **"ดาวน์โหลด SQL Seed"** หรือปุ่ม **"คืนค่าเริ่มต้น"** เพื่อดาวน์โหลดไฟล์ SQL ที่อัปเดตล่าสุดมาใช้ได้เช่นเดียวกัน*

### ขั้นตอนที่ 4: สร้างและเชื่อมต่อ Cloudflare Pages
1. ในหน้า Cloudflare Dashboard ไปที่ **Workers & Pages** -> **Overview** -> กดปุ่ม **Create application** -> เลือกแท็บ **Pages**
2. กด **Connect to Git** -> เลือกบัญชี GitHub และเลือก Repository ของโปรเจกต์ที่คุณได้ทำการอัปโหลดขึ้นไป
3. ในส่วนของ **Build settings**:
   - Framework preset: เลือก **None**
   - Build command: ปล่อยว่าง (ไม่ต้องกรอกอะไร)
   - Build output directory: ใส่ `./`
4. กด **Save and Deploy** จากนั้นระบบจะรันตัวแอปของคุณเป็นครั้งแรก (ยังเชื่อมฐานข้อมูลไม่ได้ในขั้นตอนนี้)

### ขั้นตอนที่ 5: ผูกฐานข้อมูล D1 เข้ากับแอป Pages (D1 Bindings)
1. ในหน้า Pages Project ที่เพิ่งสร้างขึ้น ไปที่แท็บ **Settings** -> **Functions**
2. เลื่อนลงมาที่หัวข้อ **D1 database bindings** -> กด **Add binding**
3. ตั้งค่าข้อมูลดังนี้:
   - **Variable name**: ใส่คำว่า `DB` (ตัวพิมพ์ใหญ่ทั้งหมด - ห้ามสะกดเป็นคำอื่นเนื่องจากโค้ด API อ้างอิงคำนี้)
   - **D1 Database**: เลือก `math_talent_db`
4. กด **Save**

### ขั้นตอนที่ 6: สั่ง Deployment ใหม่เพื่อให้ระบบทำงานได้สมบูรณ์
1. ไปที่แท็บ **Deployments** ของแอป Pages -> กดปุ่มจุดสามจุดหลังการ Deploy ล่าสุด -> เลือก **Retry deployment** (หรือทำการ Commit อะไรบางอย่างบน GitHub เพื่อให้รัน Build ใหม่)
2. เมื่อ Deploy เสร็จสิ้น สามารถคลิกลิงก์ของแอป Pages (เช่น `https://math-talent-todo.pages.dev`) เพื่อใช้งานได้ทันที!
3. สังเกตแถบมุมขวาบนของเว็บจะแสดง **"Cloud Mode (D1 Active)"** เป็นสีเขียว แสดงว่าแอปของคุณต่อฐานข้อมูลคลาวด์จริงเรียบร้อยแล้ว

---

## 💻 วิธีที่ 2: ติดตั้งผ่าน Wrangler CLI (สำหรับนักพัฒนา)

หากคอมพิวเตอร์ของคุณมี Node.js และต้องการติดตั้งผ่านหน้าจอดำ (Terminal/PowerShell):

1. **ล็อกอินเข้า Cloudflare**:
   ```bash
   npx wrangler login
   ```
2. **สร้างฐานข้อมูล D1**:
   ```bash
   npx wrangler d1 create math_talent_db
   ```
   *ให้คัดลอกค่า `database_id` ที่ Cloudflare ให้มานำมาใส่แทนที่ในไฟล์ `wrangler.toml`*
3. **รันคำสั่ง SQL สร้างโครงสร้างและนำเข้าข้อมูลตั้งต้น**:
   ```bash
   npx wrangler d1 execute math_talent_db --remote --file=schema.sql
   npx wrangler d1 execute math_talent_db --remote --file=seed.sql
   ```
4. **Deploy ตัวแอปพลิเคชันขึ้น Pages**:
   ```bash
   npx wrangler pages deploy ./ --project-name=math-talent-todo
   ```
   *หมายเหตุ: ในครั้งแรกที่ทำผ่านคอมมานด์ไลน์ อย่าลืมเข้าไปผูก Bindings ฐานข้อมูล D1 บนแดชบอร์ดตามขั้นตอนที่ 5 ของวิธีที่ 1 ด้วยนะครับ*

---

## 🛠️ การทำงานของโหมดออฟไลน์ (Local Fallback Mode)
แอปพลิเคชันถูกออกแบบด้วยโครงสร้าง **Progressive Enhancement**:
- เมื่อนำไปใช้บนเซิร์ฟเวอร์ Cloudflare ตัวระบบจะรันบนคลาวด์ D1 อัตโนมัติ
- หากคุณเปิดใช้งานไฟล์ [index.html](index.html) ในคอมพิวเตอร์ส่วนตัวของคุณโดยตรง ระบบจะสลับไปที่โหมดออฟไลน์อัตโนมัติ (แถบสถานะขึ้นสีส้ม **Local Mode (Offline)**) ข้อมูลจะแก้ไขและเซฟลงในเครื่องนั้นอย่างปลอดภัย ช่วยให้คุณใช้โปรเจกต์นี้ต่อแบบออฟไลน์ได้โดยที่หน้าจอและฟีเจอร์ใช้งานได้ครบถ้วน
- คุณสามารถทดลองกดที่แถบสถานะคลาวด์เพื่อสั่งการให้ตัวแอปพยายามทดสอบการเชื่อมต่อ API คลาวด์ใหม่ได้ทุกเวลา
