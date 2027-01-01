/**
 * GOOGLE APPS SCRIPT V4.9 (CHÈN LỊCH SỬ KẾ BÊN TAB CONFIG + TRA CỨU NHIỀU THÁNG + VAT 22 CỘT) - HỆ THỐNG QUẢN LÝ TIỀN NƯỚC
 * - Nâng cấp V4.9: Khi tạo 2 Tab Lịch sử (Bộ 01 & Bộ 02), tự động di chuyển 2 Tab mới lên nằm ngay bên phải Tab Config (thay vì nằm cuối bên phải màn hình).
 * - Hỗ trợ API action=get_customer_history giúp App tra cứu nhanh 3-12 tháng gần nhất của từng Mã KH từ các tab LichSu_*.
 * - Hỗ trợ 22 cột (A-V) trực tiếp trên Google Sheets bao gồm thông tin Hóa đơn điện tử (VAT).
 */

var SHEET_KEYS = {
  LIST1: ["LIST1", "BO01", "BỘ 01", "DANH BỘ 1", "DANHBO1"],
  LIST2: ["LIST2", "BO02", "BỘ 02", "DANH BỘ 2", "DANHBO2"],
  CONFIG: ["CONFIG", "CAIDAT", "CÀI ĐẶT", "CAI DAT"]
};

function stripAccents(str) {
  return String(str || "")
    .replace(/[àáạảãâầấậẩẫăằắặẳẵ]/g, "a")
    .replace(/[ÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴ]/g, "A")
    .replace(/[èéẹẻẽêềếệểễ]/g, "e")
    .replace(/[ÈÉẸẺẼÊỀẾỆỂỄ]/g, "E")
    .replace(/[ìíịỉĩ]/g, "i")
    .replace(/[ÌÍỊỈĨ]/g, "I")
    .replace(/[òóọỏõôồốộổỗơờớợởỡ]/g, "o")
    .replace(/[ÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠ]/g, "O")
    .replace(/[ùúụủũưừứựửữ]/g, "u")
    .replace(/[ÙÚỤỦŨƯỪỨỰỬỮ]/g, "U")
    .replace(/[ỳýỵỷỹ]/g, "y")
    .replace(/[ỲÝỴỶỸ]/g, "Y")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
}

function hasText(str, sub) {
  return String(str || "").indexOf(sub) !== -1;
}

function findSheet(ss, possibleNames) {
  var sheets = ss.getSheets();
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName().toUpperCase().trim();
    for (var j = 0; j < possibleNames.length; j++) {
      if (name === possibleNames[j].toUpperCase().trim()) {
        return sheets[i];
      }
    }
  }
  for (var i = 0; i < sheets.length; i++) {
    var name = sheets[i].getName().toUpperCase().trim();
    var keys = possibleNames;
    if (hasText(keys[0].toUpperCase(), "LIST1") || hasText(keys[0].toUpperCase(), "BO01")) {
      if ((hasText(name, "1") || hasText(name, "BO01") || hasText(name, "BỘ 01") || hasText(name, "BỘ 1")) && !hasText(stripAccents(name), "LICHSU")) {
        return sheets[i];
      }
    }
    if (hasText(keys[0].toUpperCase(), "LIST2") || hasText(keys[0].toUpperCase(), "BO02")) {
      if ((hasText(name, "2") || hasText(name, "BO02") || hasText(name, "BỘ 02") || hasText(name, "BỘ 2")) && !hasText(stripAccents(name), "LICHSU")) {
        return sheets[i];
      }
    }
    if (hasText(keys[0].toUpperCase(), "CONFIG") || hasText(keys[0].toUpperCase(), "CAI DAT")) {
      if (hasText(name, "CONFIG") || hasText(name, "CAI DAT") || hasText(name, "CAIDAT") || hasText(name, "CÀI ĐẶT")) {
        return sheets[i];
      }
    }
  }
  return null;
}

function getCustomerHistory(ss, maKH, listType, limit) {
  var targetMaKH = String(maKH || "").replace(/^'/, "").trim().toUpperCase();
  if (!targetMaKH) {
    return { status: "error", message: "Thiếu Mã KH cần tra cứu." };
  }
  var targetType = (listType === 'list2') ? 'list2' : 'list1';
  var maxSheets = Math.min(12, Math.max(1, parseInt(limit, 10) || 3));

  var sheets = ss.getSheets();
  var matched = [];

  for (var i = 0; i < sheets.length; i++) {
    var sName = sheets[i].getName();
    var clean = stripAccents(sName).toUpperCase().trim();

    if (!hasText(clean, "LICHSU") && !hasText(clean, "LICH SU")) continue;

    var isList1 = hasText(clean, "BO01") || hasText(clean, "BO 01") || hasText(clean, "BO1") || hasText(clean, "BO 1") || hasText(clean, "LIST1");
    var isList2 = hasText(clean, "BO02") || hasText(clean, "BO 02") || hasText(clean, "BO2") || hasText(clean, "BO 2") || hasText(clean, "LIST2");

    if (targetType === 'list1' && (!isList1 || isList2)) continue;
    if (targetType === 'list2' && (!isList2 || isList1)) continue;

    var m = clean.match(/(?:KY[_\s-]*|[_\s-])(\d{1,2})[_\s\/-]+(\d{4})$/);
    var month = m ? parseInt(m[1], 10) : 0;
    var year = m ? parseInt(m[2], 10) : 0;

    matched.push({
      sheet: sheets[i],
      sheetName: sName,
      month: month,
      year: year,
      sortKey: year * 100 + month
    });
  }

  // Sắp xếp từ kỳ mới nhất lùi về các tháng cũ hơn
  matched.sort(function(a, b) {
    return b.sortKey - a.sortKey;
  });

  var history = [];
  var scanCount = Math.min(maxSheets, matched.length);

  for (var k = 0; k < scanCount; k++) {
    var item = matched[k];
    var sheet = item.sheet;
    var lastRow = sheet.getLastRow();
    var lastCol = Math.min(18, sheet.getLastColumn());
    var sheetTitle = "";
    try {
      sheetTitle = String(sheet.getRange(1, 1).getValue() || "").trim();
    } catch (eTitle) {}

    var periodLabel = (item.month && item.year) ? (item.month + "/" + item.year) : item.sheetName;
    var foundRecord = null;

    if (lastRow >= 5 && lastCol >= 11) {
      var rows = sheet.getRange(5, 1, lastRow - 4, lastCol).getValues();
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var cellMaKH = String(row[0] || "").replace(/^'/, "").trim().toUpperCase();
        if (cellMaKH === targetMaKH) {
          var ni = Number(row[4]) || 0;
          var oi = Number(row[5]) || 0;
          var cons = Number(row[6]);
          if (isNaN(cons)) cons = (ni >= oi && ni > 0) ? (ni - oi) : 0;

          foundRecord = {
            sheetName: item.sheetName,
            periodLabel: periodLabel,
            sheetTitle: sheetTitle,
            found: true,
            maKH: String(row[0] || "").replace(/^'/, "").trim(),
            name: String(row[1] || ""),
            newIndex: ni,
            oldIndex: oi,
            consumption: cons,
            amount: Number(row[7]) || 0,
            oldDebt: Number(row[8]) || 0,
            paid: Number(row[9]) || 0,
            remainingDebt: Number(row[10]) || 0,
            isProcessed: row[13] === true || String(row[13]).toUpperCase() === 'TRUE',
            updatedAt: Number(row[15]) || 0,
            note: String(row[16] || "").replace(/^'/, "")
          };
          break;
        }
      }
    }

    if (foundRecord) {
      history.push(foundRecord);
    } else {
      history.push({
        sheetName: item.sheetName,
        periodLabel: periodLabel,
        sheetTitle: sheetTitle,
        found: false,
        newIndex: 0,
        oldIndex: 0,
        consumption: 0,
        amount: 0,
        oldDebt: 0,
        paid: 0,
        remainingDebt: 0
      });
    }
  }

  return {
    status: "success",
    maKH: targetMaKH,
    listType: targetType,
    totalHistoryTabs: matched.length,
    history: history
  };
}

function getLatestHistoryMap(ss) {
  var sheets = ss.getSheets();
  var list1Tabs = [];
  var list2Tabs = [];

  for (var i = 0; i < sheets.length; i++) {
    var sName = sheets[i].getName();
    var clean = stripAccents(sName).toUpperCase().trim();
    if (!hasText(clean, "LICHSU") && !hasText(clean, "LICH SU")) continue;

    var isList1 = hasText(clean, "BO01") || hasText(clean, "BO 01") || hasText(clean, "BO1") || hasText(clean, "BO 1") || hasText(clean, "LIST1");
    var isList2 = hasText(clean, "BO02") || hasText(clean, "BO 02") || hasText(clean, "BO2") || hasText(clean, "BO 2") || hasText(clean, "LIST2");

    var m = clean.match(/(?:KY[_\s-]*|[_\s-])(\d{1,2})[_\s\/-]+(\d{4})$/);
    var month = m ? parseInt(m[1], 10) : 0;
    var year = m ? parseInt(m[2], 10) : 0;
    var entry = {
      sheet: sheets[i],
      sheetName: sName,
      periodLabel: (month && year) ? (month + "/" + year) : sName,
      sortKey: year * 100 + month
    };

    if (isList1 && !isList2) list1Tabs.push(entry);
    else if (isList2 && !isList1) list2Tabs.push(entry);
  }

  list1Tabs.sort(function(a, b) { return b.sortKey - a.sortKey; });
  list2Tabs.sort(function(a, b) { return b.sortKey - a.sortKey; });

  var resultMap = {};
  var readTab = function(tabEntry, listType) {
    if (!tabEntry) return "";
    var sheet = tabEntry.sheet;
    var lastRow = sheet.getLastRow();
    var lastCol = Math.min(7, sheet.getLastColumn());
    if (lastRow >= 5 && lastCol >= 7) {
      var rows = sheet.getRange(5, 1, lastRow - 4, 7).getValues();
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var maKH = String(row[0] || "").replace(/^'/, "").replace(/\u200B/g, "").trim();
        if (!maKH) continue;
        var ni = Number(row[4]) || 0;
        var oi = Number(row[5]) || 0;
        var rawCons = row[6];
        var cons = Number(rawCons);
        if (rawCons === "" || rawCons === null || rawCons === undefined || isNaN(cons)) {
          cons = (ni >= oi && ni > 0) ? (ni - oi) : 0;
        }
        resultMap[listType + ":" + maKH] = cons;
      }
    }
    return tabEntry.periodLabel;
  };

  var list1Period = readTab(list1Tabs[0], "list1");
  var list2Period = readTab(list2Tabs[0], "list2");

  return {
    status: "success",
    list1Period: list1Period,
    list2Period: list2Period,
    map: resultMap
  };
}

function doGet(e) {
  try {
    var action = e.parameter ? e.parameter.action : '';
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    if (action === 'get_all') {
      var sheet1 = findSheet(ss, SHEET_KEYS.LIST1);
      var sheet2 = findSheet(ss, SHEET_KEYS.LIST2);
      var prevVolumes = null;
      try {
        prevVolumes = getLatestHistoryMap(ss);
      } catch (ePrev) {
        prevVolumes = null;
      }
      
      return ContentService.createTextOutput(JSON.stringify({
        status: "success",
        list1: getSheetData(sheet1),
        list2: getSheetData(sheet2),
        config: getConfigData(findSheet(ss, SHEET_KEYS.CONFIG)),
        prevVolumes: prevVolumes
      })).setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'get_latest_history') {
      var latestRes = getLatestHistoryMap(ss);
      return ContentService.createTextOutput(JSON.stringify(latestRes))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (action === 'get_customer_history') {
      var maKH = e.parameter ? e.parameter.maKH : '';
      var listType = e.parameter ? e.parameter.listType : 'list1';
      var limit = e.parameter ? e.parameter.limit : 3;
      var historyRes = getCustomerHistory(ss, maKH, listType, limit);
      return ContentService.createTextOutput(JSON.stringify(historyRes))
        .setMimeType(ContentService.MimeType.JSON);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: "Action không hợp lệ: " + action
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({status: "error", message: err.message}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doPost(e) {
  try {
    var postData = JSON.parse(e.postData.contents);
    var action = postData.action;
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    
    if (action === 'update_all') {
      var sheet1 = findSheet(ss, SHEET_KEYS.LIST1);
      var sheet2 = findSheet(ss, SHEET_KEYS.LIST2);
      
      if (!sheet1 && !sheet2) {
        throw new Error("Không tìm thấy trang tính Danh bộ 1 hoặc Danh bộ 2 trong Google Sheets.");
      }
      
      var configSheet = findSheet(ss, SHEET_KEYS.CONFIG);
      var anchorSheet = configSheet || sheet2 || sheet1;

      // 1. TỰ ĐỘNG SAO LƯU LỊCH SỬ CHO CẢ 2 BỘ TRƯỚC KHI CẬP NHẬT (CHÈN NGAY KẾ BÊN TAB CONFIG)
      if (postData.archive_suffix) {
        var suffix = postData.archive_suffix;
        try { archiveSheet(ss, sheet1, "LichSu_Bộ01_" + suffix, anchorSheet, 1); } catch(e1) {}
        try { archiveSheet(ss, sheet2, "LichSu_Bộ02_" + suffix, anchorSheet, 2); } catch(e2) {}
        try {
          if (sheet1) ss.setActiveSheet(sheet1);
        } catch(eAct) {}
      }

      // 2. Cập nhật cấu hình chung
      try { updateConfig(configSheet, postData.config); } catch(ec) {}
      
      // 3. Ghi dữ liệu mới nhất (đã reset cho kỳ mới) lên 2 trang tính làm việc chính
      var count1 = 0;
      var count2 = 0;
      if (sheet1 && postData.list1) count1 = updateOrInsertData(sheet1, postData.list1);
      if (sheet2 && postData.list2) count2 = updateOrInsertData(sheet2, postData.list2);
      
      SpreadsheetApp.flush();

      if (postData.archive_suffix) {
        return ContentService.createTextOutput(JSON.stringify({
          status: "success", 
          message: "Đã sao lưu lịch sử cả 2 Bộ [" + postData.archive_suffix + "] và Reset mở kỳ mới thành công!"
        })).setMimeType(ContentService.MimeType.JSON);
      }
      
      return ContentService.createTextOutput(JSON.stringify({
        status: "success", 
        message: "Đồng bộ dữ liệu thành công! (" + count1 + " hộ Bộ 1, " + count2 + " hộ Bộ 2)"
      })).setMimeType(ContentService.MimeType.JSON);
    }
    
    return ContentService.createTextOutput(JSON.stringify({status: "error", message: "Hành động không hợp lệ"}))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({status: "error", message: err.message}))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function getSheetData(sheet) {
  if (!sheet) return [];
  
  var maxCols = sheet.getMaxColumns();
  if (maxCols < 22) {
    sheet.insertColumnsAfter(maxCols, 22 - maxCols);
  }
  
  var data = sheet.getDataRange().getValues();
  if (data.length < 5) return [];
  
  var result = [];
  for (var i = 4; i < data.length; i++) {
    var row = data[i];
    if (!row[0] && !row[1]) continue;
    
    result.push({
      maKH: String(row[0] || "").replace(/^'/, ""),
      name: String(row[1] || ""),
      address: String(row[2] || "").replace(/^'/, ""),
      phoneTenant: String(row[3] || "").replace(/^'/, ""),
      newIndex: Number(row[4]) || 0,
      oldIndex: Number(row[5]) || 0,
      consumption: Number(row[6]) || 0,
      amount: Number(row[7]) || 0,
      oldDebt: Number(row[8]) || 0,
      paid: Number(row[9]) || 0,
      remainingDebt: Number(row[10]) || 0,
      isZalo: row[11] === true || String(row[11]).toUpperCase() === 'TRUE',
      isZaloFriend: row[12] === true || String(row[12]).toUpperCase() === 'TRUE',
      isProcessed: row[13] === true || String(row[13]).toUpperCase() === 'TRUE',
      installDate: String(row[14] || ""),
      updatedAt: Number(row[15]) || 0,
      note: String(row[16] || "").replace(/^'/, ""),
      isSubMeter: row[17] === true || String(row[17]).toUpperCase() === 'TRUE',
      vatTaxCode: String(row[18] || "").replace(/^'/, ""),
      vatEmail: String(row[19] || "").replace(/^'/, ""),
      vatCompanyName: String(row[20] || "").replace(/^'/, ""),
      isVatRegistered: row[21] === true || String(row[21]).toUpperCase() === 'TRUE'
    });
  }
  return result;
}

function updateOrInsertData(sheet, dataToUpdate) {
  if (!sheet || !dataToUpdate) return 0;
  
  var maxCols = sheet.getMaxColumns();
  if (maxCols < 22) {
    sheet.insertColumnsAfter(maxCols, 22 - maxCols);
  }
  
  try {
    sheet.getRange(4, 18).setValue("Đồng hồ phụ");
    sheet.getRange(4, 19).setValue("Mã số thuế");
    sheet.getRange(4, 20).setValue("Email nhận HĐ");
    sheet.getRange(4, 21).setValue("Tên công ty");
    sheet.getRange(4, 22).setValue("Đăng ký VAT");
  } catch(e) {}
  
  var lastRow = sheet.getLastRow();
  if (lastRow >= 5) {
    sheet.getRange(5, 1, lastRow - 4, 22).clearContent();
  }
  
  if (dataToUpdate.length === 0) return 0;
  
  var values = dataToUpdate.map(function(item) {
    return [
      String(item.maKH || ""),        // Cột A: Mã KH
      String(item.name || ""),        // Cột B: Tên
      String(item.address || ""),     // Cột C: Địa chỉ
      String(item.phoneTenant || ""),   // Cột D: SĐT
      item.newIndex || 0,             // Cột E: Chỉ số mới
      item.oldIndex || 0,             // Cột F: Chỉ số cũ
      item.consumption || 0,          // Cột G: Tiêu thụ
      item.amount || 0,               // Cột H: Thành tiền
      item.oldDebt || 0,              // Cột I: Nợ cũ
      item.paid || 0,                 // Cột J: Đã trả
      item.remainingDebt || 0,        // Cột K: Còn nợ
      item.isZalo === true,           // Cột L: Zalo (Checkbox)
      item.isZaloFriend === true,     // Cột M: Zalo Bạn (Checkbox)
      item.isProcessed === true,      // Cột N: Đã gửi (Checkbox)
      item.installDate || "",         // Cột O: Ngày thay ĐH
      item.updatedAt || 0,            // Cột P: Lịch sử cập nhật
      item.note || "",                // Cột Q: Ghi chú
      item.isSubMeter === true,       // Cột R: Đồng hồ phụ (Checkbox)
      String(item.vatTaxCode || ""),  // Cột S: Mã số thuế
      String(item.vatEmail || ""),    // Cột T: Email nhận HĐ
      String(item.vatCompanyName || ""), // Cột U: Tên công ty
      item.isVatRegistered === true   // Cột V: Đăng ký VAT (Checkbox)
    ];
  });
  
  sheet.getRange(5, 1, values.length, 22).setValues(values);
  return dataToUpdate.length;
}

function archiveSheet(ss, sourceSheet, targetName, anchorSheet, offsetFromAnchor) {
  if (!sourceSheet) return;
  
  try {
    var oldSheet = ss.getSheetByName(targetName);
    if (oldSheet) {
      ss.deleteSheet(oldSheet);
      SpreadsheetApp.flush();
    }
  } catch (e) {}
  
  try {
    var archivedSheet = sourceSheet.copyTo(ss);
    archivedSheet.setName(targetName);
    try {
      archivedSheet.setTabColor("#7f8c8d");
    } catch (e) {}
    SpreadsheetApp.flush();

    if (anchorSheet) {
      try {
        var anchorIdx = anchorSheet.getIndex();
        var totalSheets = ss.getSheets().length;
        var targetPos = Math.min(totalSheets, Math.max(1, anchorIdx + (offsetFromAnchor || 1)));
        ss.setActiveSheet(archivedSheet);
        ss.moveActiveSheet(targetPos);
        SpreadsheetApp.flush();
      } catch (eMove) {}
    }
  } catch (e) {}
}

function getConfigData(sheet) {
  if (!sheet) return null;
  var data = sheet.getDataRange().getValues();
  var config = {};
  for (var i = 0; i < data.length; i++) {
    if (data[i][0]) config[data[i][0]] = data[i][1];
  }
  return config;
}

function updateConfig(sheet, config) {
  if (!sheet || !config) return;
  sheet.clear();
  var rows = Object.keys(config).map(function(key) { return [key, config[key]]; });
  if (rows.length > 0) {
    sheet.getRange(1, 1, rows.length, 2).setValues(rows);
  }
}
