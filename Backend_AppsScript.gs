function doGet(e) {
  var sheetName = e.parameter.sheet;
  if (!sheetName) {
    return ContentService.createTextOutput(JSON.stringify({error: "Sheet tidak valid"}))
                         .setMimeType(ContentService.MimeType.JSON);
  }
  
  if (sheetName === "public_guru") {
    var sheetAdmin = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("admin");
    if (!sheetAdmin) return ContentService.createTextOutput(JSON.stringify([])).setMimeType(ContentService.MimeType.JSON);
    
    var rawAdmin = sheetAdmin.getDataRange().getValues();
    var result = [];
    if (rawAdmin.length > 1) {
      var headersAdmin = rawAdmin[0].map(function(h) { return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); });
      var idxNama = headersAdmin.indexOf("nama");
      var idxMapel = headersAdmin.indexOf("mapel");
      
      for (var i = 1; i < rawAdmin.length; i++) {
        if (idxNama !== -1 && idxMapel !== -1) {
           result.push({
             nama: rawAdmin[i][idxNama],
             mapel: rawAdmin[i][idxMapel]
           });
        }
      }
    }
    return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
  }
  
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) {
    if (sheetName === "admin") {
      sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet("admin");
      sheet.appendRow(["nama", "username", "password", "role", "mapel", "kelas"]);
      sheet.appendRow(["Admin Utama", "admin", "admin123", "Administrator", "", ""]);
    } else if (sheetName === "absen") {
      sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet("absen");
      sheet.appendRow(["waktu", "tanggal", "kelas", "mapel", "guru", "nisn", "nama", "status", "keterangan"]);
    } else if (sheetName === "jurnal") {
      sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet("jurnal");
      sheet.appendRow(["waktu", "tanggal", "guru", "kelas", "mapel", "topik", "catatan"]);
    } else if (sheetName === "draft_tugas") {
      sheet = SpreadsheetApp.getActiveSpreadsheet().insertSheet("draft_tugas");
      sheet.appendRow(["username", "nama", "kelas", "id_materi", "judul", "isi_html", "updated_at"]);
    } else {
      return ContentService.createTextOutput(JSON.stringify([]))
                           .setMimeType(ContentService.MimeType.JSON);
    }
  }
  
  var rawData = sheet.getDataRange().getValues();
  var displayData = sheet.getDataRange().getDisplayValues();
  
  if (rawData.length <= 1) {
    return ContentService.createTextOutput(JSON.stringify([]))
                         .setMimeType(ContentService.MimeType.JSON);
  }
  
  // Baca nama header secara dinamis & kebal geser posisi
  var headers = rawData[0].map(function(h) {
    return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); 
  });
  
  var result = [];
  for (var i = 1; i < rawData.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      if (headers[j]) {
        // Ambil displayData khusus untuk waktu & tanggal agar format (00:00 & YYYY-MM-DD) aman dari pergeseran UTC
        if (headers[j] === "waktu" || headers[j] === "timestamp" || headers[j] === "tanggal" || headers[j] === "tgl") {
           obj[headers[j]] = displayData[i][j];
        } else {
           obj[headers[j]] = rawData[i][j];
        }
        
        // Simpan key dengan huruf asli juga untuk kompatibilitas Admin Panel (CRUD)
        var originalHeader = rawData[0][j].toString().trim();
        if (originalHeader) {
           var origLower = originalHeader.toLowerCase();
           if (origLower === "waktu" || origLower === "timestamp" || origLower === "tanggal" || origLower === "tgl") {
               obj[originalHeader] = displayData[i][j];
           } else {
               obj[originalHeader] = rawData[i][j];
           }
        }
      }
    }
    
    // TAMBAHAN UNTUK ADMIN PANEL: Menyimpan nomor baris untuk Edit/Hapus
    obj.rowNumber = i + 1; 
    
    result.push(obj);
  }
  
  return ContentService.createTextOutput(JSON.stringify(result))
                       .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var postData = JSON.parse(e.postData.contents);
    var action = postData.action;
    var sheetName = postData.sheet;
    var data = postData.data; // Dipakai di fungsi admin jika ada JSON string
    
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    // Beberapa action lama tidak mengirim sheetName, jadi didefinisikan secara lokal jika diperlukan.
    var sheet = sheetName ? ss.getSheetByName(sheetName) : null;
    
    // ----------------------------------------------------
    // ACTION 1: MENYIMPAN NILAI KUIS/PRAKTIK (FUNGSI LAMA)
    // ----------------------------------------------------
    if (action === 'saveScore') {
      sheet = ss.getSheetByName(sheetName);
      if (!sheet) throw new Error("Sheet tidak ditemukan");
      
      var headersRow = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      
      // Ambil data langsung dari postData (sesuai script lama)
      var pData = postData.data || postData;
      
      // Otomatis buat header jawaban jika belum ada di sheet
      var normalizedHeaders = headersRow.map(function(h) {
        return h.toString().toLowerCase().replace(/[^a-z0-9]/g, '');
      });
      
      if (pData.jawaban && pData.jawaban.length > 0) {
        var addedNewHeader = false;
        for (var k = 0; k < pData.jawaban.length; k++) {
          var expectedHeaderName = "jawaban" + (k + 1);
          if (normalizedHeaders.indexOf(expectedHeaderName) === -1) {
            var newColIdx = headersRow.length + 1;
            sheet.getRange(1, newColIdx).setValue("Jawaban " + (k + 1));
            headersRow.push("Jawaban " + (k + 1));
            normalizedHeaders.push(expectedHeaderName);
            addedNewHeader = true;
          }
        }
      }
      
      // Otomatis buat header urutan_soal jika belum ada
      if (pData.urutan_soal && normalizedHeaders.indexOf("urutansoal") === -1) {
        var newColIdx = headersRow.length + 1;
        sheet.getRange(1, newColIdx).setValue("Urutan Soal");
        headersRow.push("Urutan Soal");
        normalizedHeaders.push("urutansoal");
      }
      
      var newRow = new Array(headersRow.length).fill("");
      
      for (var i = 0; i < headersRow.length; i++) {
        var headerName = headersRow[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
        
        if (headerName === "username") newRow[i] = pData.username;
        else if (headerName === "nilai" || headerName === "skor") newRow[i] = pData.nilai;
        else if (headerName === "timestamp") newRow[i] = pData.timestamp;
        else if (headerName === "nama") newRow[i] = pData.nama;
        else if (headerName === "tipe") newRow[i] = pData.tipe;
        else if (headerName === "idmateri" || headerName === "id_materi") newRow[i] = pData.id_materi;
        else if (headerName === "waktu") newRow[i] = pData.waktu;
        else if (headerName === "urutansoal" || headerName === "urutan_soal") newRow[i] = pData.urutan_soal;
        else if (headerName.indexOf("jawaban") === 0) {
          var idx = parseInt(headerName.replace("jawaban", "")) - 1;
          if (pData.jawaban && pData.jawaban[idx] !== undefined) {
             newRow[i] = pData.jawaban[idx];
          }
        }
      }
      
      sheet.appendRow(newRow);
      return ContentService.createTextOutput(JSON.stringify({status: "success"}))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    // ----------------------------------------------------
    // ACTION 2: MENGAMBIL WAKTU TIMER KUIS (FUNGSI LAMA)
    // ----------------------------------------------------
    if (action === "getTimer") {
      sheet = ss.getSheetByName(sheetName);
      if (!sheet) throw new Error("Sheet tidak ditemukan");
      var pData = postData.data || postData;
      
      var rawData = sheet.getDataRange().getValues();
      if (rawData.length > 0) {
        var headers = rawData[0].map(function(h) { return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); });
        
        var idxUser = headers.indexOf("username");
        var idxMateri = headers.indexOf("idmateri");
        if(idxMateri === -1) idxMateri = headers.indexOf("id_materi");
        var idxWaktu = headers.indexOf("waktuaktif");
        
        if(idxUser !== -1 && idxMateri !== -1 && idxWaktu !== -1) {
          for (var i = rawData.length - 1; i >= 1; i--) {
            if (rawData[i][idxUser] == pData.username && rawData[i][idxMateri] == pData.id_materi) {
              return ContentService.createTextOutput(JSON.stringify({status: "success", waktu_aktif: rawData[i][idxWaktu]}))
                                   .setMimeType(ContentService.MimeType.JSON);
            }
          }
        }
      }
      return ContentService.createTextOutput(JSON.stringify({status: "success", waktu_aktif: 0}))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    // ----------------------------------------------------
    // ACTION 3: MENYIMPAN/SYNC WAKTU TIMER KUIS (FUNGSI LAMA)
    // ----------------------------------------------------
    if (action === "syncTimer") {
      sheet = ss.getSheetByName(sheetName);
      if (!sheet) throw new Error("Sheet tidak ditemukan");
      var pData = postData.data || postData;
      
      var rawData = sheet.getDataRange().getValues();
      var headers = [];
      
      // Jika sheet masih benar-benar kosong, buatkan header otomatis
      if (rawData.length === 0 || rawData[0].length === 0 || rawData[0][0] === "") {
        sheet.getRange(1, 1, 1, 3).setValues([["username", "idmateri", "waktuaktif"]]);
        headers = ["username", "idmateri", "waktuaktif"];
        rawData = sheet.getDataRange().getValues();
      } else {
        headers = rawData[0].map(function(h) { return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); });
      }
      
      var idxUser = headers.indexOf("username");
      var idxMateri = headers.indexOf("idmateri");
      if (idxMateri === -1) idxMateri = headers.indexOf("id_materi");
      var idxWaktu = headers.indexOf("waktuaktif");
      
      // Jika ternyata headernya tidak sesuai format, paksa saja ke indeks 0, 1, dan 2
      if (idxUser === -1) idxUser = 0;
      if (idxMateri === -1) idxMateri = 1;
      if (idxWaktu === -1) idxWaktu = 2;
      
      var found = false;
      for (var i = rawData.length - 1; i >= 1; i--) {
        if (rawData[i][idxUser] == pData.username && rawData[i][idxMateri] == pData.id_materi) {
          sheet.getRange(i + 1, idxWaktu + 1).setValue(pData.waktu_aktif);
          found = true;
          break;
        }
      }
      
      if (!found) {
        var newRow = new Array(Math.max(headers.length, 3)).fill("");
        newRow[idxUser] = pData.username;
        newRow[idxMateri] = pData.id_materi;
        newRow[idxWaktu] = pData.waktu_aktif;
        sheet.appendRow(newRow);
      }
      
      return ContentService.createTextOutput(JSON.stringify({status: "success"}))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION: SAVE LOGIN DATA
    // ===============================================
    if (action === "saveLogin") {
      sheet = ss.getSheetByName("logLogin");
      if (!sheet) {
        sheet = ss.insertSheet("logLogin");
        sheet.appendRow(["username", "nama", "kelas", "waktu", "status"]);
      }
      
      var pData = postData.data || postData;
      sheet.appendRow([
         pData.username || "-",
         pData.nama || "-",
         pData.kelas || "-",
         pData.waktu || new Date().toISOString(),
         pData.status || "Sukses"
      ]);
      
      return ContentService.createTextOutput(JSON.stringify({status: "success"}))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION: UPLOAD TUGAS
    // ===============================================
    if (action === "uploadTugas") {
      var pData = postData.data || postData;
      
      // Ambil folder ID dari settings
      var settingsSheet = ss.getSheetByName("settings");
      var folderId = "";
      if (settingsSheet) {
         var setObj = settingsSheet.getDataRange().getValues();
         for(var s=1; s<setObj.length; s++){
            if(setObj[s][0] === "FOLDER_TUGAS") { folderId = setObj[s][1]; break; }
         }
      }
      if (!folderId) {
         throw new Error("Folder ID belum diatur oleh Admin. Hubungi Admin.");
      }
      
      try {
         var folder = DriveApp.getFolderById(folderId);
         var file;
         if (pData.htmlContent) {
             // Konversi HTML murni ke PDF via GAS
             var htmlTemplate = `
                 <!DOCTYPE html>
                 <html>
                 <head>
                     <meta charset="UTF-8">
                     <style>
                         body { font-family: Arial, sans-serif; padding: 20px; line-height: 1.5; color: #111; word-wrap: break-word; overflow-wrap: break-word; }
                         .kop { border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                         .kop h1 { margin: 0; font-size: 22px; font-weight: bold; }
                         .kop p { margin: 5px 0 0 0; font-size: 14px; color: #333; }
                         img { max-width: 100%; height: auto; display: block; margin: 10px 0; }
                         p { margin-bottom: 1em; word-break: break-word; white-space: pre-wrap; }
                         ul, ol { margin-bottom: 1em; padding-left: 20px; word-break: break-word; }
                     </style>
                 </head>
                 <body>
                     <div class="kop">
                         <h1>${pData.judul || "Tugas"}</h1>
                         <p><b>Nama:</b> ${pData.nama || "-"}</p>
                         <p><b>Kelas:</b> ${pData.kelas || "-"}</p>
                         <p><b>Waktu Pengumpulan:</b> ${Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "dd/MM/yyyy HH:mm")}</p>
                     </div>
                     <div class="content">
                         ${pData.htmlContent}
                     </div>
                 </body>
                 </html>
             `;
             var blobHtml = Utilities.newBlob(htmlTemplate, MimeType.HTML, "tugas.html");
             var pdfBlob = blobHtml.getAs(MimeType.PDF);
             pdfBlob.setName(pData.filename);
             file = folder.createFile(pdfBlob);
         } else if (pData.base64) {
             // Decode Base64 (Untuk backward compatibility jika ada fitur lain yang masih pakai base64)
             var splitBase = pData.base64.split(',');
             var type = splitBase[0].split(';')[0].replace('data:', '');
             var byteCharacters = Utilities.base64Decode(splitBase[1]);
             var blob = Utilities.newBlob(byteCharacters, type, pData.filename);
             file = folder.createFile(blob);
         } else {
             throw new Error("Tidak ada data file yang dikirim.");
         }
         
         // Atur izin file agar bisa dilihat oleh siapa saja yang memiliki link (tanpa harus login Google)
         try {
             file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
         } catch (sharingError) {
             // Abaikan jika akun Google Workspace sekolah melarang berbagi file publik
             Logger.log("Gagal set izin sharing: " + sharingError.toString());
         }
         
         var fileUrl = file.getUrl();
         var docxMeta = extractMetadataFromDocxFileId(file.getId());
         
         var fileMetaObj = {
           nama_asli: pData.nama_asli || pData.filename,
           ukuran_formatted: pData.ukuran_file || (file.getSize() / 1024).toFixed(2) + " KB",
           tipe_file: pData.tipe_file || "DOCX",
           pertama_dibuat: docxMeta.pertama_dibuat,
           pembuat_asli: docxMeta.pembuat_asli
         };

         // Simpan record ke logTugas dengan mapping header dinamis agar kebal pergeseran kolom
         var sheetTugas = ss.getSheetByName("logTugas");
         if (!sheetTugas) {
            sheetTugas = ss.insertSheet("logTugas");
            sheetTugas.appendRow(["username", "nama", "kelas", "id_materi", "materi", "tipe", "link_tugas", "waktu", "nama_asli", "ukuran_file", "tipe_file", "metadata", "pertama_dibuat", "pembuat_asli"]);
         }
         
         var now = new Date();
         var timeStr = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
         
         var headersRow = sheetTugas.getRange(1, 1, 1, Math.max(14, sheetTugas.getLastColumn())).getValues()[0];
         var normalizedHeaders = headersRow.map(function(h) {
            return h.toString().toLowerCase().replace(/[^a-z0-9]/g, '');
         });
         
         var rowDataMap = {
           username: pData.username || "-",
           nama: pData.nama || "-",
           kelas: pData.kelas || "-",
           idmateri: pData.id_materi || "-",
           materi: pData.judul || "Tugas",
           tipe: pData.tipe || "Tugas",
           linktugas: fileUrl,
           file: fileUrl,
           waktu: timeStr,
           namaasli: fileMetaObj.nama_asli,
           ukuranfile: fileMetaObj.ukuran_formatted,
           tipefile: fileMetaObj.tipe_file,
           metadata: JSON.stringify(fileMetaObj),
           pertamadibuat: docxMeta.pertama_dibuat,
           pembuatasli: docxMeta.pembuat_asli
         };
         
         var newRow = new Array(headersRow.length).fill("");
         for (var col = 0; col < headersRow.length; col++) {
            var hClean = normalizedHeaders[col];
            if (rowDataMap.hasOwnProperty(hClean)) {
               newRow[col] = rowDataMap[hClean];
            }
         }
         sheetTugas.appendRow(newRow);
         
         return ContentService.createTextOutput(JSON.stringify({status: "success", url: fileUrl}))
                              .setMimeType(ContentService.MimeType.JSON);
      } catch (err) {
         throw new Error("Gagal mengupload file: " + err.message);
      }
    }

    // ===============================================
    // ACTION: BATCH EXTRACT METADATA BERKAS LAMA
    // ===============================================
    if (action === "batchExtractPastMetadata") {
      var updatedCount = jalankanEkstraksiTugasLama();
      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        updatedCount: updatedCount || 0,
        message: "Berhasil mengekstrak metadata dari " + (updatedCount || 0) + " berkas tugas lama."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION: PERBAIKI DATA LOG TUGAS BERGESER
    // ===============================================
    if (action === "fixShiftedLogTugas") {
      var fixedCount = perbaikiDataLogTugasBergeser();
      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        fixedCount: fixedCount || 0,
        message: "Berhasil merapikan " + (fixedCount || 0) + " baris data logTugas yang bergeser."
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION: REORDER DATA (DRAG AND DROP)
    // ===============================================
    if (action === "reorderData") {
      var sheet = ss.getSheetByName(postData.sheetName);
      if (!sheet) throw new Error("Sheet tidak ditemukan");
      
      var newOrder = postData.newOrder; // Array of row numbers (1-based index from sheet)
      if (!newOrder || !Array.isArray(newOrder)) throw new Error("Invalid newOrder format");
      
      var allData = sheet.getDataRange().getValues();
      var headers = allData[0];
      var newDataRows = [];
      
      var processedRows = new Set();
      
      // Masukkan data berdasarkan urutan baru
      for (var i = 0; i < newOrder.length; i++) {
        var rIdx = newOrder[i] - 1; // Konversi rowNumber (Google Sheet) ke array index (0-based)
        if (rIdx > 0 && rIdx < allData.length) {
          newDataRows.push(allData[rIdx]);
          processedRows.add(rIdx);
        }
      }
      
      // Masukkan baris lain yang mungkin tidak ikut di-reorder (misal disembunyikan filter)
      // Taruh di bawah (atau di posisinya) agar data tidak hilang
      for (var i = 1; i < allData.length; i++) {
        if (!processedRows.has(i)) {
          newDataRows.push(allData[i]);
        }
      }
      
      if (newDataRows.length > 0) {
        // Timpa data mulai dari baris ke-2
        sheet.getRange(2, 1, newDataRows.length, headers.length).setValues(newDataRows);
        SpreadsheetApp.flush(); // Force write to sheet
      }
      
      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        message: "Urutan berhasil diperbarui"
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION 4: ADD / EDIT DATA (ADMIN PANEL)
    // ===============================================
    if (action === "saveData") {
      if (!sheet) {
        if (sheetName === "settings") {
          sheet = ss.insertSheet("settings");
          sheet.appendRow(["key", "value"]);
        } else if (sheetName === "draft_tugas") {
          sheet = ss.insertSheet("draft_tugas");
          sheet.appendRow(["username", "nama", "kelas", "id_materi", "judul", "isi_html", "updated_at"]);
        } else {
          sheet = ss.insertSheet(sheetName);
        }
      }

      var dataToSave;
      try {
        // Karena di admin.html data dikirim sebagai JSON string di dalam JSON,
        // kita parse lagi properti data-nya.
        dataToSave = (typeof data === "string") ? JSON.parse(data) : data;
      } catch (err) {
        throw new Error("Format data tidak valid (bukan JSON)");
      }

      var headers = sheet.getRange(1, 1, 1, Math.max(1, sheet.getLastColumn())).getValues()[0];
      if (headers.length === 1 && headers[0] === "") headers = []; // Empty sheet edge case
      
      var normalizedHeaders = headers.map(function(h) { return h.toString().trim().toLowerCase(); });
      
      // Otomatis tambahkan kolom baru jika belum ada di sheet
      for (var key in dataToSave) {
        if (dataToSave.hasOwnProperty(key)) {
           var keyLower = key.toString().trim().toLowerCase();
           if (normalizedHeaders.indexOf(keyLower) === -1) {
              headers.push(key);
              normalizedHeaders.push(keyLower);
              sheet.getRange(1, headers.length).setValue(key);
           }
        }
      }
      
      // DEDUP / OVERWRITE GUARD KHUSUS DRAFT TUGAS:
      if ((!postData.rowNumber || postData.rowNumber === "") && sheetName === "draft_tugas") {
        var existingDrafts = sheet.getDataRange().getValues();
        if (existingDrafts.length > 1) {
          var hList = existingDrafts[0].map(function(h) { return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); });
          var uIdx = hList.indexOf("username");
          var mIdx = hList.indexOf("idmateri");
          if (mIdx === -1) mIdx = hList.indexOf("id_materi");
          
          if (uIdx !== -1 && mIdx !== -1) {
            var targetUser = (dataToSave.username || "").toString().toLowerCase().replace(/[^a-z0-9]/g, '').trim();
            var targetMat = (dataToSave.id_materi || dataToSave.idmateri || "").toString().toLowerCase().replace(/[^a-z0-9]/g, '').trim();
            
            for (var r = existingDrafts.length - 1; r >= 1; r--) {
              var rUser = existingDrafts[r][uIdx].toString().toLowerCase().replace(/[^a-z0-9]/g, '').trim();
              var rMat = existingDrafts[r][mIdx].toString().toLowerCase().replace(/[^a-z0-9]/g, '').trim();
              if (rUser === targetUser && rMat === targetMat) {
                postData.rowNumber = r + 1; // Pakai kembali nomor baris yang sudah ada (overwrite)!
                break;
              }
            }
          }
        }
      }
      
      // JIKA MENGEDIT BARIS YANG ADA
      if (postData.rowNumber && postData.rowNumber !== "") {
        var rowNum = parseInt(postData.rowNumber);
        var updateRow = new Array(headers.length).fill("");
        var existingData = sheet.getRange(rowNum, 1, 1, headers.length).getValues()[0];
        
        for (var i = 0; i < headers.length; i++) {
          var h = headers[i].toString().trim(); 
          var hLower = h.toLowerCase();
          var hNorm = hLower.replace(/[^a-z0-9]/g, '');
          
          if (dataToSave[h] !== undefined) {
             updateRow[i] = dataToSave[h];
          } else if (dataToSave[hLower] !== undefined) {
             updateRow[i] = dataToSave[hLower];
          } else if (hNorm === "idmateri" && (dataToSave.id_materi !== undefined || dataToSave["ID Materi"] !== undefined || dataToSave.idmateri !== undefined || dataToSave.materi !== undefined)) {
             updateRow[i] = dataToSave.id_materi || dataToSave["ID Materi"] || dataToSave.idmateri || dataToSave.materi;
          } else {
             updateRow[i] = existingData[i]; 
          }
        }
        sheet.getRange(rowNum, 1, 1, headers.length).setValues([updateRow]);
        return ContentService.createTextOutput(JSON.stringify({ status: "success", rowNumber: rowNum, message: "Data berhasil diperbarui" }))
                             .setMimeType(ContentService.MimeType.JSON);
      } 
      // JIKA MENAMBAH BARIS BARU
      else {
        var newRow = new Array(headers.length).fill("");
        for (var i = 0; i < headers.length; i++) {
          var h = headers[i].toString().trim();
          var hLower = h.toLowerCase();
          var hNorm = hLower.replace(/[^a-z0-9]/g, '');
          
          if (dataToSave[h] !== undefined) {
             newRow[i] = dataToSave[h];
          } else if (dataToSave[hLower] !== undefined) {
             newRow[i] = dataToSave[hLower];
          } else if (hNorm === "idmateri" && (dataToSave.id_materi !== undefined || dataToSave["ID Materi"] !== undefined || dataToSave.idmateri !== undefined || dataToSave.materi !== undefined)) {
             newRow[i] = dataToSave.id_materi || dataToSave["ID Materi"] || dataToSave.idmateri || dataToSave.materi;
          }
        }
        sheet.appendRow(newRow);
        var addedRowIndex = sheet.getLastRow();
        return ContentService.createTextOutput(JSON.stringify({ status: "success", rowNumber: addedRowIndex, message: "Data baru berhasil ditambahkan" }))
                             .setMimeType(ContentService.MimeType.JSON);
      }
    }

    // ===============================================
    // ACTION: SAVE DATA BULK (ADMIN PANEL - MASSAL)
    // ===============================================
    if (action === "saveDataBulk") {
      var payloads = postData.payloads;
      if (!payloads || !Array.isArray(payloads)) throw new Error("Payloads tidak valid");
      
      var successCount = 0;
      var sheetCache = {};
      
      for (var p = 0; p < payloads.length; p++) {
         var item = payloads[p];
         var shName = item.sheet;
         
         if (!sheetCache[shName]) {
             var s = ss.getSheetByName(shName);
             if (!s) {
                if (shName === "absen") {
                  s = ss.insertSheet("absen");
                  s.appendRow(["waktu", "tanggal", "kelas", "mapel", "guru", "nisn", "nama", "status", "keterangan"]);
                } else if (shName === "jurnal") {
                  s = ss.insertSheet("jurnal");
                  s.appendRow(["waktu", "tanggal", "guru", "kelas", "mapel", "topik", "catatan"]);
                } else {
                  throw new Error("Sheet " + shName + " tidak ditemukan");
                }
             }
             sheetCache[shName] = s;
         }
         var sh = sheetCache[shName];
         
         var dataToSave;
         try {
            dataToSave = (typeof item.data === "string") ? JSON.parse(item.data) : item.data;
         } catch (err) {
            continue;
         }
         
         var headers = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0];
         var normalizedHeaders = headers.map(function(h) { return h.toString().trim().toLowerCase(); });
         
         for (var key in dataToSave) {
            if (dataToSave.hasOwnProperty(key)) {
               var keyLower = key.toString().trim().toLowerCase();
               if (normalizedHeaders.indexOf(keyLower) === -1) {
                  headers.push(key);
                  normalizedHeaders.push(keyLower);
                  sh.getRange(1, headers.length).setValue(key);
               }
            }
         }
         
         if (item.rowNumber && item.rowNumber !== "") {
            var rowNum = parseInt(item.rowNumber);
            var updateRow = new Array(headers.length).fill("");
            var existingData = sh.getRange(rowNum, 1, 1, headers.length).getValues()[0];
            
            for (var i = 0; i < headers.length; i++) {
               var h = headers[i].toString().trim();
               var hLower = h.toLowerCase();
               var hNorm = hLower.replace(/[^a-z0-9]/g, '');
               
               if (dataToSave[h] !== undefined) {
                  updateRow[i] = dataToSave[h];
               } else if (dataToSave[hLower] !== undefined) {
                  updateRow[i] = dataToSave[hLower];
               } else if (hNorm === "idmateri" && (dataToSave.id_materi !== undefined || dataToSave["ID Materi"] !== undefined || dataToSave.idmateri !== undefined || dataToSave.materi !== undefined)) {
                  updateRow[i] = dataToSave.id_materi || dataToSave["ID Materi"] || dataToSave.idmateri || dataToSave.materi;
               } else {
                  updateRow[i] = existingData[i];
               }
            }
            sh.getRange(rowNum, 1, 1, headers.length).setValues([updateRow]);
            successCount++;
         } else {
            var newRow = new Array(headers.length).fill("");
            for (var i = 0; i < headers.length; i++) {
               var h = headers[i].toString().trim();
               var hLower = h.toLowerCase();
               var hNorm = hLower.replace(/[^a-z0-9]/g, '');
               if (dataToSave[h] !== undefined) {
                  newRow[i] = dataToSave[h];
               } else if (dataToSave[hLower] !== undefined) {
                  newRow[i] = dataToSave[hLower];
               } else if (hNorm === "idmateri" && (dataToSave.id_materi !== undefined || dataToSave["ID Materi"] !== undefined || dataToSave.idmateri !== undefined || dataToSave.materi !== undefined)) {
                  newRow[i] = dataToSave.id_materi || dataToSave["ID Materi"] || dataToSave.idmateri || dataToSave.materi;
               }
            }
            sh.appendRow(newRow);
            successCount++;
         }
      }
      
      return ContentService.createTextOutput(JSON.stringify({ status: "success", successCount: successCount }))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION 5: DELETE DATA (ADMIN PANEL)
    // ===============================================
    if (action === "deleteData") {
      if (!sheet) throw new Error("Sheet " + sheetName + " tidak ditemukan");

      var rowNum = parseInt(postData.rowNumber);
      if (rowNum && rowNum > 1) {
        sheet.deleteRow(rowNum);
        return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Data berhasil dihapus" }))
                             .setMimeType(ContentService.MimeType.JSON);
      } else {
        throw new Error("Nomor baris tidak valid");
      }
    }
    
    // ===============================================
    // ACTION 6: UPDATE NILAI LANGSUNG (ADMIN PANEL)
    // ===============================================
    if (action === "updateNilaiByUsernameMateri") {
       var sheetNilai = ss.getSheetByName("listNilai");
       if (!sheetNilai) throw new Error("Sheet listNilai tidak ditemukan");
       
       var targetUser = (postData.username || "").toString().trim();
       var targetMateri = (postData.id_materi || postData["ID Materi"] || postData.idmateri || postData.materi || "").toString().trim();
       var newNilai = postData.nilai;
       var newWaktu = postData.waktu; // Durasi baru
       var targetNama = postData.nama || "";
       var targetKelas = postData.kelas || "";
       var targetJudul = postData.judul || "";
       
       var sheetData = sheetNilai.getDataRange().getValues();
       var headers = sheetData[0];
       var userCol = -1, materiCols = [], nilaiCol = -1, waktuCol = -1, namaCol = -1, kelasCol = -1, judulCol = -1;
       
       for(var i = 0; i < headers.length; i++){
          var h = headers[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
          if(h === "username" || h === "nisn") userCol = i;
          if(h === "id_materi" || h === "idmateri" || h === "modul") materiCols.push(i);
          if(h === "nilai" || h === "skor") nilaiCol = i;
          if(h === "waktu" || h === "durasi") waktuCol = i;
          if(h === "nama" || h === "namasiswa" || h === "namalengkap") namaCol = i;
          if(h === "kelas" || h === "tingkat") kelasCol = i;
          if(h === "judul" || h === "materi") judulCol = i;
       }
       
       if(userCol === -1 || materiCols.length === 0 || nilaiCol === -1) {
         throw new Error("Struktur kolom listNilai tidak lengkap (butuh username, id_materi, nilai)");
       }
       
       var targetUserNorm = targetUser.toLowerCase();
       var targetMateriNorm = targetMateri.toLowerCase().replace(/[^a-z0-9]/g, '');
       
       var updated = false;
       for(var j = sheetData.length - 1; j > 0; j--) {
          var rowUsername = sheetData[j][userCol].toString().trim().toLowerCase();
          
          var matchesMateri = false;
          for (var m = 0; m < materiCols.length; m++) {
             var rowMVal = sheetData[j][materiCols[m]].toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
             if (rowMVal && (rowMVal === targetMateriNorm || (targetMateriNorm && (rowMVal.indexOf(targetMateriNorm) !== -1 || targetMateriNorm.indexOf(rowMVal) !== -1)))) {
                matchesMateri = true;
                break;
             }
          }
          
          if(rowUsername === targetUserNorm && matchesMateri) {
             sheetNilai.getRange(j + 1, nilaiCol + 1).setValue(newNilai);
             for (var m = 0; m < materiCols.length; m++) {
                 sheetNilai.getRange(j + 1, materiCols[m] + 1).setValue(targetMateri);
             }
             if (waktuCol !== -1 && newWaktu !== undefined) {
                 sheetNilai.getRange(j + 1, waktuCol + 1).setValue(newWaktu);
             }
             if (namaCol !== -1 && targetNama !== "") {
                 sheetNilai.getRange(j + 1, namaCol + 1).setValue(targetNama);
             }
             if (kelasCol !== -1 && targetKelas !== "") {
                 sheetNilai.getRange(j + 1, kelasCol + 1).setValue(targetKelas);
             }
             if (judulCol !== -1 && targetJudul !== "") {
                 sheetNilai.getRange(j + 1, judulCol + 1).setValue(targetJudul);
             }
             
             // Update timestamp
             var now = new Date();
             var timeStr = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
             for (var colIdx = 0; colIdx < headers.length; colIdx++) {
                 var hT = headers[colIdx].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
                 if ((hT === "timestamp" || hT === "waktusubmit" || hT === "tanggal" || hT === "waktu") && colIdx !== waktuCol) {
                     sheetNilai.getRange(j + 1, colIdx + 1).setValue(timeStr);
                 }
             }
             
             updated = true;
             break;
          }
       }
       
       if(updated) {
         return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Nilai & Durasi berhasil diperbarui" }))
                              .setMimeType(ContentService.MimeType.JSON);
       } else {
         var newRow = new Array(headers.length).fill("");
         newRow[userCol] = targetUser;
         for (var m = 0; m < materiCols.length; m++) {
             newRow[materiCols[m]] = targetMateri;
         }
         newRow[nilaiCol] = newNilai;
         if(namaCol !== -1) newRow[namaCol] = targetNama;
         if(kelasCol !== -1) newRow[kelasCol] = targetKelas;
         if(judulCol !== -1 && targetJudul !== "") newRow[judulCol] = targetJudul;
         
         for(var i = 0; i < headers.length; i++){
           var h = headers[i].toString().toLowerCase();
           if(h === "waktu" || h === "timestamp") {
              var now = new Date();
              newRow[i] = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
           }
           if (waktuCol !== -1 && i === waktuCol && newWaktu !== undefined) {
              newRow[i] = newWaktu;
           }
           if(h === "tipe" || h === "jenis") newRow[i] = "Kuis";
         }
         sheetNilai.appendRow(newRow);
         return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Nilai baru berhasil ditambahkan" }))
                              .setMimeType(ContentService.MimeType.JSON);
       }
    }

     // ACTION: DELETE NILAI BY USERNAME & MATERI (ADMIN PANEL)
     // ======================================================
     if (action === "deleteNilaiByUsernameMateri" || action === "hapusNilaiByUsernameMateri") {
        var sheetNilai = ss.getSheetByName("listNilai");
        if (!sheetNilai) throw new Error("Sheet listNilai tidak ditemukan");
        
        var targetUser = (postData.username || "").toString().trim().toLowerCase();
        var targetMateri = (postData.id_materi || postData["ID Materi"] || postData.idmateri || postData.materi || "").toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
        
        var sheetData = sheetNilai.getDataRange().getValues();
        var headers = sheetData[0];
        var userCol = -1, materiCols = [];
        
        for(var i = 0; i < headers.length; i++){
           var h = headers[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
           if(h === "username" || h === "nisn") userCol = i;
           if(h === "id_materi" || h === "idmateri" || h === "modul") materiCols.push(i);
        }
        
        if(userCol === -1 || materiCols.length === 0) {
          throw new Error("Struktur kolom listNilai tidak lengkap");
        }
        
        var deletedCount = 0;
        for(var j = sheetData.length - 1; j > 0; j--) {
           var rowUsername = sheetData[j][userCol].toString().trim().toLowerCase();
           var matchesMateri = false;
           for (var m = 0; m < materiCols.length; m++) {
              var rowMVal = sheetData[j][materiCols[m]].toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
              if (rowMVal && (rowMVal === targetMateri || (targetMateri && (rowMVal.indexOf(targetMateri) !== -1 || targetMateri.indexOf(rowMVal) !== -1)))) {
                 matchesMateri = true;
                 break;
              }
           }
           
           if(rowUsername === targetUser && matchesMateri) {
              sheetNilai.deleteRow(j + 1);
              deletedCount++;
           }
        }
        
        return ContentService.createTextOutput(JSON.stringify({ status: "success", message: deletedCount + " data nilai berhasil dihapus" }))
                             .setMimeType(ContentService.MimeType.JSON);
     }

    if (action === "updateNilaiBulk") {
         var sheetNilai = ss.getSheetByName("listNilai");
         if (!sheetNilai) throw new Error("Sheet listNilai tidak ditemukan");
         
         var bulkData = postData.data; // Array of objects
         if(!bulkData || !Array.isArray(bulkData)) throw new Error("Format data bulk tidak valid");
         
         var sheetData = sheetNilai.getDataRange().getValues();
         var headers = sheetData[0];
         var userCol = -1, materiCols = [], nilaiCol = -1, waktuCol = -1, namaCol = -1, kelasCol = -1, judulCol = -1;
         
         for(var i = 0; i < headers.length; i++){
            var h = headers[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
            if(h === "username" || h === "nisn") userCol = i;
            if(h === "id_materi" || h === "idmateri" || h === "modul") materiCols.push(i);
            if(h === "nilai" || h === "skor") nilaiCol = i;
            if(h === "waktu" || h === "durasi") waktuCol = i;
            if(h === "nama" || h === "namasiswa" || h === "namalengkap") namaCol = i;
            if(h === "kelas" || h === "tingkat") kelasCol = i;
            if(h === "judul" || h === "materi") judulCol = i;
         }
         
         if(userCol === -1 || materiCols.length === 0 || nilaiCol === -1) {
           throw new Error("Struktur kolom listNilai tidak lengkap (butuh username, id_materi, nilai)");
         }
         
         var newRows = [];
         
         for (var d = 0; d < bulkData.length; d++) {
             var item = bulkData[d];
             var targetUser = (item.username || "").toString().trim();
             var targetMateri = (item.id_materi || item["ID Materi"] || item.idmateri || item.materi || "").toString().trim();
             var newNilai = item.nilai;
             var newWaktu = item.waktu;
             var targetNama = item.nama || "";
             var targetKelas = item.kelas || "";
             var targetJudul = item.judul || item.materi || "";
             var targetMateriNorm = targetMateri.toLowerCase().replace(/[^a-z0-9]/g, '');
             
             var updated = false;
             for(var j = sheetData.length - 1; j > 0; j--) {
                var rowUsername = sheetData[j][userCol].toString().trim().toLowerCase();
                
                var matchesMateri = false;
                for (var m = 0; m < materiCols.length; m++) {
                   var rowMVal = sheetData[j][materiCols[m]].toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
                   if (rowMVal && (rowMVal === targetMateriNorm || (targetMateriNorm && (rowMVal.indexOf(targetMateriNorm) !== -1 || targetMateriNorm.indexOf(rowMVal) !== -1)))) {
                      matchesMateri = true;
                      break;
                   }
                }
                
                if(rowUsername === targetUser.toLowerCase() && matchesMateri) {
                   sheetNilai.getRange(j + 1, nilaiCol + 1).setValue(newNilai);
                   for (var m = 0; m < materiCols.length; m++) {
                       sheetNilai.getRange(j + 1, materiCols[m] + 1).setValue(targetMateri);
                   }
                   if (waktuCol !== -1 && newWaktu !== undefined) {
                       sheetNilai.getRange(j + 1, waktuCol + 1).setValue(newWaktu);
                   }
                   if (namaCol !== -1 && targetNama !== "") {
                       sheetNilai.getRange(j + 1, namaCol + 1).setValue(targetNama);
                   }
                   if (kelasCol !== -1 && targetKelas !== "") {
                       sheetNilai.getRange(j + 1, kelasCol + 1).setValue(targetKelas);
                   }
                   if (judulCol !== -1 && targetJudul !== "") {
                       sheetNilai.getRange(j + 1, judulCol + 1).setValue(targetJudul);
                   }
                   
                   var now = new Date();
                   var timeStr = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
                   for (var colIdx = 0; colIdx < headers.length; colIdx++) {
                       var hT = headers[colIdx].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
                       if ((hT === "timestamp" || hT === "waktusubmit" || hT === "tanggal" || hT === "waktu") && colIdx !== waktuCol) {
                           sheetNilai.getRange(j + 1, colIdx + 1).setValue(timeStr);
                       }
                   }
                   
                   updated = true;
                   break;
                }
             }
             
             if (!updated) {
                 var newRow = new Array(headers.length).fill("");
                 newRow[userCol] = targetUser;
                 for (var m = 0; m < materiCols.length; m++) {
                     newRow[materiCols[m]] = targetMateri;
                 }
                 newRow[nilaiCol] = newNilai;
                 if(namaCol !== -1) newRow[namaCol] = targetNama;
                 if(kelasCol !== -1) newRow[kelasCol] = targetKelas;
                 if(judulCol !== -1 && targetJudul !== "") newRow[judulCol] = targetJudul;
                 
                 for(var i = 0; i < headers.length; i++){
                   var h = headers[i].toString().toLowerCase();
                   if(h === "waktu" || h === "timestamp") {
                      var now = new Date();
                      newRow[i] = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");
                   }
                   if (waktuCol !== -1 && i === waktuCol && newWaktu !== undefined) {
                      newRow[i] = newWaktu;
                   }
                   if(h === "tipe" || h === "jenis") newRow[i] = "Kuis";
                 }
                 newRows.push(newRow);
             }
         }
         
         if (newRows.length > 0) {
             var lastRow = sheetNilai.getLastRow();
             sheetNilai.getRange(lastRow + 1, 1, newRows.length, headers.length).setValues(newRows);
         }
         
         return ContentService.createTextOutput(JSON.stringify({ status: "success", message: bulkData.length + " data nilai berhasil disimpan" }))
                              .setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION 7: MARK TUGAS READ (ADMIN PANEL)
    // ===============================================
    if (action === "markTugasRead") {
      var sheetTugas = ss.getSheetByName("logTugas");
      if (!sheetTugas) throw new Error("Sheet logTugas tidak ditemukan");
      
      var rowNum = parseInt(postData.rowNumber);
      if (!rowNum || rowNum < 2) throw new Error("Nomor baris tidak valid");
      
      var newStatus = postData.status; // "Sudah" atau "Belum"
      
      var headers = sheetTugas.getRange(1, 1, 1, sheetTugas.getLastColumn()).getValues()[0];
      var statusCol = -1;
      
      for (var i = 0; i < headers.length; i++) {
         if (headers[i].toString().toLowerCase() === "status_periksa") {
            statusCol = i + 1;
            break;
         }
      }
      
      // Jika kolom status_periksa belum ada, buat otomatis di kanan
      if (statusCol === -1) {
         statusCol = headers.length + 1;
         sheetTugas.getRange(1, statusCol).setValue("status_periksa");
      }
      
      sheetTugas.getRange(rowNum, statusCol).setValue(newStatus);
      return ContentService.createTextOutput(JSON.stringify({ status: "success", message: "Status tugas diperbarui" }))
                           .setMimeType(ContentService.MimeType.JSON);
    }

    // ===============================================
    // ACTION: UPDATE MATERI ID & SYNC SOAL
    // ===============================================
    if (action === "updateMateriId") {
      var rowNum = parseInt(postData.rowNumber);
      var oldId = (postData.oldId || "").toString().trim();
      var newId = (postData.newId || "").toString().trim();
      var tingkatMateri = (postData.tingkat || "X").toString().trim();
      var dataToSave = JSON.parse(postData.data);
      var sheetMateri = ss.getSheetByName("materi");
      var sheetSoal = ss.getSheetByName("soal");
      
      if (newId !== "") {
        var allMateri = sheetMateri.getDataRange().getValues();
        var headersM = allMateri[0];
        var idxIdM = -1, idxTingkatM = -1;
        for(var i=0; i<headersM.length; i++){
          var h = headersM[i] ? headersM[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '') : "";
          if(h === "idmateri" || h === "id_materi" || h === "materiid" || h === "id") idxIdM = i;
          if(h === "tingkat" || h === "kelas") idxTingkatM = i;
        }
        for (var i = 1; i < allMateri.length; i++) {
          if (i + 1 === rowNum) continue;
          var rowIdRaw = allMateri[i][idxIdM];
          var rowId = rowIdRaw ? rowIdRaw.toString().trim() : "";
          
          var rowTingkatRaw = allMateri[i][idxTingkatM];
          var rowTingkat = rowTingkatRaw ? rowTingkatRaw.toString().trim() : "";
          
          function getTingkatPure(t) {
            if(!t) return "X";
            t = t.toString().toUpperCase();
            if(t.includes("XII")) return "XII";
            if(t.includes("XI")) return "XI";
            if(t.includes("X")) return "X";
            return t;
          }
          if (rowId === newId && getTingkatPure(rowTingkat) === getTingkatPure(tingkatMateri)) {
            return ContentService.createTextOutput(JSON.stringify({ status: "error", message: "ID Materi '" + newId + "' sudah digunakan di tingkat " + rowTingkat }))
                                 .setMimeType(ContentService.MimeType.JSON);
          }
        }
      }

      var headers = sheetMateri.getDataRange().getValues()[0];
      var normalizedHeaders = headers.map(function(h) { return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); });
      for (var key in dataToSave) {
        if (dataToSave.hasOwnProperty(key)) {
          var keyLower = key.toString().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (normalizedHeaders.indexOf(keyLower) === -1) {
            sheetMateri.getRange(1, headers.length + 1).setValue(key);
            headers.push(key);
            normalizedHeaders.push(keyLower);
          }
        }
      }
      var updateRow = new Array(headers.length).fill("");
      var existingData = sheetMateri.getRange(rowNum, 1, 1, headers.length).getValues()[0];
      for (var i = 0; i < headers.length; i++) {
        var h = headers[i].toString().trim();
        var hLower = h.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (dataToSave[h] !== undefined) updateRow[i] = dataToSave[h];
        else if (dataToSave[hLower] !== undefined) updateRow[i] = dataToSave[hLower];
        else if (hLower === "idmateri" || hLower === "id_materi") updateRow[i] = newId;
        else updateRow[i] = existingData[i];
      }
      sheetMateri.getRange(rowNum, 1, 1, headers.length).setValues([updateRow]);

      // 3. Sinkronisasi ke Sheet Soal
      var syncCount = 0;
      var foundCount = 0;
      if (oldId !== "" && oldId !== newId && sheetSoal) {
        var soalData = sheetSoal.getDataRange().getValues();
        var headersSoal = soalData[0];
        var idxIdSoal = -1;
        
        // Cari kolom ID di Soal dengan sangat teliti
        for(var k=0; k<headersSoal.length; k++){
           var hs = headersSoal[k] ? headersSoal[k].toString().toLowerCase().replace(/[^a-z0-9]/g, '').trim() : "";
           if(hs === "idmateri" || hs === "id_materi" || hs === "materiid" || hs === "modul" || hs === "id") { 
             idxIdSoal = k; 
             break; 
           }
        }

        if (idxIdSoal !== -1) {
          // Ambil seluruh kolom ID soal untuk diproses di memori (lebih cepat)
          var rangeSoal = sheetSoal.getRange(1, idxIdSoal + 1, sheetSoal.getLastRow(), 1);
          var colValues = rangeSoal.getValues();
          
          for (var j = 1; j < colValues.length; j++) {
            var valSoal = colValues[j][0] ? colValues[j][0].toString().trim() : "";
            if (valSoal == oldId) { // Gunakan == untuk pencocokan angka/teks yang longgar
              colValues[j][0] = newId;
              syncCount++;
            }
          }
          
          // Simpan kembali sekaligus jika ada yang berubah
          if (syncCount > 0) {
            rangeSoal.setValues(colValues);
          }
        }
      }

      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        message: "Materi diperbarui. " + syncCount + " baris di sheet soal disinkronkan." 
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    // ========================================================
    // ACTION: BATCH CREATE EXAM FROM SELECTED QUESTIONS
    // ========================================================
    if (action === "createExamFromSelectedQuestions") {
      var sheetMateri = ss.getSheetByName("materi");
      var sheetSoal = ss.getSheetByName("soal");
      if (!sheetMateri || !sheetSoal) throw new Error("Sheet kuis/materi tidak ditemukan");
      
      // 1. Tambahkan materi kuis baru
      var headersM = sheetMateri.getRange(1, 1, 1, sheetMateri.getLastColumn()).getValues()[0];
      var newRowM = new Array(headersM.length).fill("");
      for (var i = 0; i < headersM.length; i++) {
        var h = headersM[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
        if (h === "idmateri" || h === "id_materi" || h === "materiid" || h === "id") newRowM[i] = postData.newExamId;
        else if (h === "judul" || h === "materi" || h === "namamateri") newRowM[i] = postData.newExamTitle;
        else if (h === "mapel" || h === "matapelajaran") newRowM[i] = postData.newExamMapel;
        else if (h === "tingkat" || h === "kelas") newRowM[i] = postData.newExamKelas;
        else if (h === "tipe") newRowM[i] = "Kuis";
        else if (h === "status") newRowM[i] = "Aktif";
      }
      sheetMateri.appendRow(newRowM);
      
      // 2. Salin soal terpilih dengan ID Materi Ujian baru
      var headersS = sheetSoal.getRange(1, 1, 1, sheetSoal.getLastColumn()).getValues()[0];
      var idxIdMateriS = -1;
      var idxIdSoalS = -1;
      
      for (var i = 0; i < headersS.length; i++) {
        var h = headersS[i].toString().toLowerCase().replace(/[^a-z0-9]/g, '');
        if (h === "idmateri" || h === "id_materi" || h === "materiid") idxIdMateriS = i;
        if (h === "id" || h === "idsoal") idxIdSoalS = i;
      }
      
      var selectedRows = postData.selectedQuestionRows; // Array of row numbers
      var newSoalRows = [];
      
      for (var r = 0; r < selectedRows.length; r++) {
        var rowNum = parseInt(selectedRows[r]);
        var rowData = sheetSoal.getRange(rowNum, 1, 1, headersS.length).getValues()[0];
        
        // Ubah ID Materi ke ID Ujian Baru
        if (idxIdMateriS !== -1) {
          rowData[idxIdMateriS] = postData.newExamId;
        }
        // Perbarui ID Soal agar unik (misal: UA-XI-1_1, UA-XI-1_2)
        if (idxIdSoalS !== -1) {
          rowData[idxIdSoalS] = postData.newExamId + "_" + (r + 1);
        }
        
        newSoalRows.push(rowData);
      }
      
      if (newSoalRows.length > 0) {
        var lastRowS = sheetSoal.getLastRow();
        sheetSoal.getRange(lastRowS + 1, 1, newSoalRows.length, headersS.length).setValues(newSoalRows);
      }
      
      return ContentService.createTextOutput(JSON.stringify({ 
        status: "success", 
        message: "Ujian Akhir berhasil dibuat dengan " + newSoalRows.length + " soal." 
      })).setMimeType(ContentService.MimeType.JSON);
    }

    // ========================================================
    // ACTION: PROXY UNDUH FILE GOOGLE DRIVE UTUH (BASE64) UNTUK KOREKSI AI
    // Menghindari CORS browser & thumbnail halaman 1 lh3.googleusercontent.com
    // ========================================================
    if (action === "getDriveFileBase64") {
      var targetFileId = (postData.fileId || "").toString().trim();
      if (!targetFileId && postData.fileUrl) {
        var idMatch = postData.fileUrl.toString().match(/[-\w]{25,}/);
        if (idMatch) targetFileId = idMatch[0];
      }
      if (!targetFileId) {
        throw new Error("Parameter fileId/fileUrl tidak valid.");
      }

      var driveFile = DriveApp.getFileById(targetFileId);
      var origMime = driveFile.getMimeType();
      var fileName = driveFile.getName() || "dokumen";
      var fileBlob = null;
      var resolvedMime = origMime;

      // Tangani Google Docs / Slides / Sheets native agar diekspor utuh ke DOCX/PDF
      if (origMime === MimeType.GOOGLE_DOCS || origMime === "application/vnd.google-apps.document") {
        try {
          var exportDocxUrl = "https://docs.google.com/document/d/" + targetFileId + "/export?format=docx";
          var exportRes = UrlFetchApp.fetch(exportDocxUrl, {
            headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
            muteHttpExceptions: true
          });
          if (exportRes.getResponseCode() === 200) {
            fileBlob = exportRes.getBlob();
            resolvedMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
            if (!/\.docx$/i.test(fileName)) fileName += ".docx";
          }
        } catch (expErr) {
          Logger.log("Export Google Docs to DOCX fallback: " + expErr.toString());
        }
        if (!fileBlob) {
          fileBlob = driveFile.getAs(MimeType.PDF);
          resolvedMime = "application/pdf";
          if (!/\.pdf$/i.test(fileName)) fileName += ".pdf";
        }
      } else if (
        origMime === MimeType.GOOGLE_SLIDES ||
        origMime === MimeType.GOOGLE_SHEETS ||
        origMime === "application/vnd.google-apps.presentation" ||
        origMime === "application/vnd.google-apps.spreadsheet"
      ) {
        fileBlob = driveFile.getAs(MimeType.PDF);
        resolvedMime = "application/pdf";
        if (!/\.pdf$/i.test(fileName)) fileName += ".pdf";
      } else {
        fileBlob = driveFile.getBlob();
        resolvedMime = fileBlob.getContentType() || origMime || "application/octet-stream";
      }

      var rawBytes = fileBlob.getBytes();
      var maxAllowedBytes = 15 * 1024 * 1024; // Batas aman 15 MB untuk Apps Script
      if (rawBytes.length > maxAllowedBytes) {
        throw new Error("Ukuran file terlalu besar (" + (rawBytes.length / (1024 * 1024)).toFixed(2) + " MB). Maksimal 15 MB.");
      }

      // Ekstrak metadata pembuat asli jika dokumen Word (.docx)
      var docxMeta = null;
      if (
        /\.docx$/i.test(fileName) ||
        resolvedMime.indexOf("wordprocessingml") !== -1 ||
        origMime === MimeType.GOOGLE_DOCS
      ) {
        try {
          docxMeta = extractMetadataFromDocxFileId(targetFileId);
        } catch (metaErr) {
          docxMeta = null;
        }
      }

      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        fileId: targetFileId,
        name: fileName,
        mimeType: resolvedMime,
        size: rawBytes.length,
        base64: Utilities.base64Encode(rawBytes),
        docxMeta: docxMeta
      })).setMimeType(ContentService.MimeType.JSON);
    }
 
    throw new Error("Aksi tidak dikenali: " + action);

  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({status: "error", message: error.message || error.toString()}))
                         .setMimeType(ContentService.MimeType.JSON);
  }
}

// ========================================================
// FUNGSI UTAMA: JALANKAN EKSTRAKSI METADATA DARI EDITOR (▶ RUN)
// ========================================================
function jalankanEkstraksiTugasLama() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetTugas = ss.getSheetByName("logTugas");
  if (!sheetTugas) {
    Logger.log("❌ Sheet logTugas tidak ditemukan!");
    return 0;
  }

  var lastRow = sheetTugas.getLastRow();
  var lastCol = Math.max(14, sheetTugas.getLastColumn());
  if (lastRow <= 1) {
    Logger.log("❌ Data logTugas masih kosong.");
    return 0;
  }

  var fullRange = sheetTugas.getRange(1, 1, lastRow, lastCol);
  var rawData = fullRange.getValues();
  var headerRow = rawData[0];

  // Map header names normalized
  var headersClean = headerRow.map(function(h) { return h.toString().toLowerCase().replace(/[^a-z0-9]/g, ''); });

  // Pastikan kolom metadata ada di Baris 1
  var colsToAdd = ["nama_asli", "ukuran_file", "tipe_file", "metadata", "pertama_dibuat", "pembuat_asli"];
  for (var k = 0; k < colsToAdd.length; k++) {
    var cClean = colsToAdd[k].replace(/[^a-z0-9]/g, '');
    if (headersClean.indexOf(cClean) === -1) {
      headerRow.push(colsToAdd[k]);
      headersClean.push(cClean);
    }
  }

  // Tulis kembali Header Baris 1 yang sudah diperbarui & diperlengkap
  sheetTugas.getRange(1, 1, 1, headerRow.length).setValues([headerRow]);
  SpreadsheetApp.flush();

  var idxMeta = headersClean.indexOf("metadata");
  var idxCreated = headersClean.indexOf("pertamadibuat");
  var idxAuthor = headersClean.indexOf("pembuatasli");
  var idxNamaAsli = headersClean.indexOf("namaasli");

  Logger.log("📌 Posisi Kolom -> metadata: Kolom " + (idxMeta + 1) + ", pertama_dibuat: Kolom " + (idxCreated + 1) + ", pembuat_asli: Kolom " + (idxAuthor + 1));

  var updatedCount = 0;

  for (var i = 1; i < rawData.length; i++) {
    var row = rawData[i];
    var fileUrl = "";
    var fileId = "";

    // Cari cell yang berisi URL Google Drive di baris ini secara otomatis
    for (var c = 0; c < row.length; c++) {
      var cellVal = row[c] ? row[c].toString().trim() : "";
      if (cellVal.includes("drive.google.com") || cellVal.includes("docs.google.com")) {
        fileUrl = cellVal;
        var match = fileUrl.match(/[-\w]{25,}/);
        if (match) fileId = match[0];
        break;
      }
    }

    if (fileId) {
      Logger.log("⚡ Memproses Baris " + (i + 1) + " | File ID: " + fileId);
      var docxMeta = extractMetadataFromDocxFileId(fileId);

      var materiJudul = row[4] || row[3] || "Tugas";

      var metaObj = {
        nama_asli: materiJudul,
        ukuran_formatted: "",
        tipe_file: "DOCX",
        pertama_dibuat: docxMeta.pertama_dibuat,
        pembuat_asli: docxMeta.pembuat_asli
      };

      if (idxNamaAsli !== -1) sheetTugas.getRange(i + 1, idxNamaAsli + 1).setValue(materiJudul);
      if (idxMeta !== -1) sheetTugas.getRange(i + 1, idxMeta + 1).setValue(JSON.stringify(metaObj));
      if (idxCreated !== -1) sheetTugas.getRange(i + 1, idxCreated + 1).setValue(docxMeta.pertama_dibuat);
      if (idxAuthor !== -1) sheetTugas.getRange(i + 1, idxAuthor + 1).setValue(docxMeta.pembuat_asli);
      
      Logger.log("   ✅ Baris " + (i + 1) + " BERHASIL DITULIS -> Tgl: [" + docxMeta.pertama_dibuat + "] | Author: [" + docxMeta.pembuat_asli + "]");
      updatedCount++;
    }
  }

  SpreadsheetApp.flush();
  Logger.log("=== EKSTRAKSI SELESAI ===");
  Logger.log("🎉 Berhasil memperbarui metadata dari " + updatedCount + " berkas tugas ke sheet logTugas.");
  return updatedCount;
}

// ============================================
// FUNGSI EKSTRAKSI METADATA WORD (.DOCX) SAKTI
// ============================================
function extractMetadataFromDocxFileId(fileId) {
  try {
    var file = DriveApp.getFileById(fileId);
    var mime = file.getMimeType();
    var blob = null;

    // 1. Ambil Blob DOCX (jika file berupa Google Docs native, export dulu sebagai DOCX via OAuth Apps Script)
    if (mime === MimeType.GOOGLE_DOCS || mime === "application/vnd.google-apps.document") {
      try {
        var exportUrl = "https://docs.google.com/document/d/" + fileId + "/export?format=docx";
        var res = UrlFetchApp.fetch(exportUrl, {
          headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
          muteHttpExceptions: true
        });
        if (res.getResponseCode() === 200) {
          blob = res.getBlob();
        }
      } catch(exportErr) {
        Logger.log("Export Docs err: " + exportErr.toString());
      }
    }

    if (!blob) {
      blob = file.getBlob();
    }

    // KRUSIAL: Set Content-Type ke application/zip agar Utilities.unzip() Apps Script tidak melempar Exception Error
    if (blob) {
      try { blob.setContentType("application/zip"); } catch(e) {}
    }

    var created = "";
    var creator = "";
    var lastModDate = "";
    var lastModBy = "";

    // 2. Ekstrak docProps/core.xml dari file DOCX
    if (blob) {
      try {
        var unzipped = Utilities.unzip(blob);
        for (var i = 0; i < unzipped.length; i++) {
          if (unzipped[i].getName() === "docProps/core.xml") {
            var xmlStr = unzipped[i].getDataAsString();
            var createdMatch = xmlStr.match(/<dcterms:created[^>]*>(.*?)<\/dcterms:created>/);
            var creatorMatch = xmlStr.match(/<dc:creator[^>]*>(.*?)<\/dc:creator>/);
            var modifiedMatch = xmlStr.match(/<dcterms:modified[^>]*>(.*?)<\/dcterms:modified>/);
            var lastModByMatch = xmlStr.match(/<cp:lastModifiedBy[^>]*>(.*?)<\/cp:lastModifiedBy>/);

            if (createdMatch && createdMatch[1]) {
              try {
                var d = new Date(createdMatch[1]);
                if (!isNaN(d.getTime())) {
                  created = Utilities.formatDate(d, Session.getScriptTimeZone(), "dd MMM yyyy, HH:mm");
                } else {
                  created = createdMatch[1];
                }
              } catch(e) { created = createdMatch[1]; }
            }
            if (creatorMatch && creatorMatch[1]) {
              creator = creatorMatch[1];
            }
            if (modifiedMatch && modifiedMatch[1]) {
              try {
                var dm = new Date(modifiedMatch[1]);
                if (!isNaN(dm.getTime())) {
                  lastModDate = Utilities.formatDate(dm, Session.getScriptTimeZone(), "dd MMM yyyy, HH:mm");
                } else {
                  lastModDate = modifiedMatch[1];
                }
              } catch(e) { lastModDate = modifiedMatch[1]; }
            }
            if (lastModByMatch && lastModByMatch[1]) {
              lastModBy = lastModByMatch[1];
            }
            break;
          }
        }
      } catch(unzipErr) {
        Logger.log("Unzip err for file " + fileId + ": " + unzipErr.toString());
      }
    }

    return { 
      pertama_dibuat: created || "-", 
      pembuat_asli: creator || "-",
      terakhir_diubah: lastModDate || created || "-",
      editor_terakhir: lastModBy || creator || "-"
    };
  } catch(e) {
    Logger.log("Err extract file " + fileId + ": " + e.toString());
    return { pertama_dibuat: "-", pembuat_asli: "-", terakhir_diubah: "-", editor_terakhir: "-" };
  }
}

// ============================================
// FUNGSI UNTUK MENGAKTIFKAN OTORISASI DRIVE
// ============================================
function setupAwal() {
  // Jalankan fungsi ini SATU KALI dari editor Apps Script 
  // untuk memunculkan popup izin akses penuh ke Google Drive.
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var folder = DriveApp.getRootFolder();
  var dummyFile = folder.createFile("dummy_auth_file.txt", "dummy", MimeType.PLAIN_TEXT);
  dummyFile.setTrashed(true);
  Logger.log("Otorisasi berhasil. Script kini memiliki akses penuh untuk menulis file ke Drive.");
}

// ========================================================
// FUNGSI PERBAIKAN: MERAPIKAN DATA LOG TUGAS YANG BERGESER
// ========================================================
function perbaikiDataLogTugasBergeser() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheetTugas = ss.getSheetByName("logTugas");
  if (!sheetTugas) {
    Logger.log("❌ Sheet logTugas tidak ditemukan!");
    return 0;
  }

  var lastRow = sheetTugas.getLastRow();
  var lastCol = sheetTugas.getLastColumn();
  if (lastRow <= 1) {
    Logger.log("❌ Data logTugas kosong.");
    return 0;
  }

  var rawData = sheetTugas.getRange(1, 1, lastRow, lastCol).getValues();
  var fixedCount = 0;

  // Header acuan baris 1 normal:
  // [0] username, [1] nama, [2] kelas, [3] id_materi, [4] materi, [5] tipe, [6] link_tugas, [7] waktu, [8] nama_asli, ...

  for (var i = 1; i < rawData.length; i++) {
    var row = rawData[i];
    var colG = row[6] ? row[6].toString().trim() : ""; // Seharusnya link_tugas, tapi jika bergeser isinya "tugas"
    var colH = row[7] ? row[7].toString().trim() : ""; // Seharusnya waktu, tapi jika bergeser isinya URL drive/docs
    
    // Indikator kuat baris bergeser:
    // Kolom H berisi link Google Drive / Google Docs sementara Kolom G berisi tipe ("tugas" / "Editor") bukan link URL
    var isShifted = (colH.includes("drive.google.com") || colH.includes("docs.google.com")) &&
                    (!colG.includes("http://") && !colG.includes("https://"));

    if (isShifted) {
      var sNama = row[1] || "-";
      Logger.log("⚠️ Mendeteksi baris bergeser di Baris " + (i + 1) + " (Siswa: " + sNama + ")");
      
      var namaAsli = row[2];  // Bergeser ke Kolom C
      var kelas = row[3];     // Bergeser ke Kolom D
      var idMateri = row[4];  // Bergeser ke Kolom E
      var materi = row[5];    // Bergeser ke Kolom F
      var tipe = row[6];      // Bergeser ke Kolom G
      var linkTugas = row[7]; // Bergeser ke Kolom H
      var waktu = row[8];     // Bergeser ke Kolom I

      // Kembalikan ke posisi normal pada Kolom C s/d I (Kolom 3 s/d 9):
      // Kolom C (3): kelas
      // Kolom D (4): id_materi
      // Kolom E (5): materi
      // Kolom F (6): tipe
      // Kolom G (7): link_tugas
      // Kolom H (8): waktu
      // Kolom I (9): nama_asli
      sheetTugas.getRange(i + 1, 3, 1, 7).setValues([[
        kelas,
        idMateri,
        materi,
        tipe,
        linkTugas,
        waktu,
        namaAsli
      ]]);

      fixedCount++;
      Logger.log("   ✅ Baris " + (i + 1) + " BERHASIL DIRAPIKAN: Kelas=[" + kelas + "], id_materi=[" + idMateri + "], link=[" + linkTugas + "]");
    }
  }

  SpreadsheetApp.flush();
  Logger.log("=== SELESAI ===");
  Logger.log("🎉 Berhasil merapikan " + fixedCount + " baris data tugas yang bergeser.");
  return fixedCount;
}
