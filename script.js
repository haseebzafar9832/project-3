/* Saves each survey response in this browser and redraws the dataset. */
(function () {
  "use strict";

  var STORAGE_KEY = "student-body-measures-v1";
  var GENDERS = ["Male", "Female", "Prefer not to say"];
  var LIMITS = {
    age: { min: 16, max: 70, label: "age" },
    height: { min: 120, max: 220, label: "height" },
    weight: { min: 30, max: 200, label: "weight" }
  };

  var form = document.getElementById("survey-form");
  var statusNode = document.getElementById("status");
  var previewNode = document.getElementById("bmi-preview");
  var recordsBody = document.getElementById("records-body");
  var recordsTable = document.getElementById("records-table");
  var emptyState = document.getElementById("empty-state");
  var exportButton = document.getElementById("export-button");
  var clearButton = document.getElementById("clear-button");
  var recordCount = document.getElementById("record-count");
  var datasetCount = document.getElementById("dataset-count");
  var meanAge = document.getElementById("mean-age");
  var meanHeight = document.getElementById("mean-height");
  var meanWeight = document.getElementById("mean-weight");
  var meanBmi = document.getElementById("mean-bmi");

  var records = loadRecords();
  var clearArmed = false;
  var clearTimer = 0;

  form.addEventListener("submit", onSubmit);
  form.addEventListener("input", onInput);
  form.addEventListener("wheel", onWheel, { passive: true });
  recordsBody.addEventListener("click", onTableClick);
  exportButton.addEventListener("click", exportCsv);
  clearButton.addEventListener("click", onClear);

  updatePreview();
  render();

  function onSubmit(event) {
    event.preventDefault();
    var draft = readDraft();
    var errors = validate(draft);
    showErrors(errors);

    if (hasErrors(errors)) {
      focusFirstError(errors);
      setStatus("Check the highlighted fields.");
      return;
    }

    var record = {
      n: nextNumber(records),
      gender: draft.gender,
      age: Number(draft.age),
      height: Number(draft.height),
      weight: Number(draft.weight),
      at: new Date().toISOString()
    };

    records.push(record);
    saveRecords();
    form.reset();
    showErrors({});
    updatePreview();
    render();
    setStatus("Saved " + formatId(record.n) + ".");
  }

  function onInput(event) {
    var target = event.target;
    if (target.name === "gender") clearFieldError("gender");
    if (target.id) clearFieldError(target.id);
    updatePreview();
  }

  function onWheel(event) {
    if (document.activeElement && document.activeElement.type === "number") {
      document.activeElement.blur();
    }
  }

  function onTableClick(event) {
    var button = event.target.closest("button[data-id]");
    if (!button) return;
    var id = Number(button.getAttribute("data-id"));
    records = records.filter(function (record) {
      return record.n !== id;
    });
    saveRecords();
    render();
    setStatus("Removed " + formatId(id) + ".");
  }

  function onClear() {
    if (!records.length) return;
    if (!clearArmed) {
      clearArmed = true;
      clearButton.textContent = "Confirm clear";
      clearButton.classList.add("danger");
      window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(disarmClear, 6000);
      setStatus("Click Confirm clear to delete every record.");
      return;
    }
    records = [];
    saveRecords();
    render();
    setStatus("Dataset cleared.");
  }

  function disarmClear() {
    var armed = clearArmed;
    clearArmed = false;
    window.clearTimeout(clearTimer);
    clearButton.textContent = "Clear dataset";
    clearButton.classList.remove("danger");
    if (armed && statusNode.textContent === "Click Confirm clear to delete every record.") {
      setStatus("");
    }
  }

  function readDraft() {
    var data = new FormData(form);
    return {
      gender: String(data.get("gender") || ""),
      age: String(data.get("age") || ""),
      height: String(data.get("height") || ""),
      weight: String(data.get("weight") || "")
    };
  }

  function validate(draft) {
    var errors = {};
    if (GENDERS.indexOf(draft.gender) === -1) errors.gender = "Select a gender.";
    checkNumber(errors, "age", draft.age, true);
    checkNumber(errors, "height", draft.height, false);
    checkNumber(errors, "weight", draft.weight, false);
    return errors;
  }

  function checkNumber(errors, name, raw, whole) {
    var limits = LIMITS[name];
    if (raw.trim() === "") {
      errors[name] = "Enter " + limits.label + ".";
      return;
    }
    var value = Number(raw);
    if (!isFinite(value) || (whole && !isWhole(value))) {
      errors[name] = whole
        ? "Enter " + limits.label + " as a whole number."
        : "Enter " + limits.label + " as a number.";
      return;
    }
    if (value < limits.min || value > limits.max) {
      errors[name] = "Enter " + limits.label + " from " + limits.min + " to " + limits.max + ".";
    }
  }

  function isWhole(value) {
    return Math.abs(value - Math.round(value)) < 1e-9;
  }

  function hasErrors(errors) {
    return Object.keys(errors).length > 0;
  }

  function showErrors(errors) {
    ["gender", "age", "height", "weight"].forEach(function (name) {
      var message = errors[name] || "";
      document.getElementById(name + "-error").textContent = message;
      var control = name === "gender"
        ? document.getElementById("gender-field")
        : document.getElementById(name);
      if (message) control.setAttribute("aria-invalid", "true");
      else control.removeAttribute("aria-invalid");
    });
  }

  function clearFieldError(name) {
    var node = document.getElementById(name + "-error");
    if (!node) return;
    node.textContent = "";
    var control = name === "gender"
      ? document.getElementById("gender-field")
      : document.getElementById(name);
    if (control) control.removeAttribute("aria-invalid");
  }

  function focusFirstError(errors) {
    if (errors.gender) {
      form.querySelector('input[name="gender"]').focus();
      return;
    }
    if (errors.age) document.getElementById("age").focus();
    else if (errors.height) document.getElementById("height").focus();
    else if (errors.weight) document.getElementById("weight").focus();
  }

  function updatePreview() {
    var height = Number(document.getElementById("height").value);
    var weight = Number(document.getElementById("weight").value);
    if (!isFinite(height) || !isFinite(weight) || height <= 0 || weight <= 0) {
      previewNode.textContent = "BMI is calculated from height and weight when you save.";
      return;
    }
    var bmi = bodyMassIndex(height, weight);
    previewNode.textContent = "Preview BMI " + bmi.toFixed(1) + " · " + bmiBand(bmi);
  }

  function render() {
    disarmClear();
    recordCount.textContent = String(records.length);
    datasetCount.textContent = records.length === 1 ? "1 record" : records.length + " records";
    meanAge.textContent = formatAverage(average(records, function (record) { return record.age; }));
    meanHeight.textContent = formatAverage(average(records, function (record) { return record.height; }));
    meanWeight.textContent = formatAverage(average(records, function (record) { return record.weight; }));
    meanBmi.textContent = formatAverage(average(records, function (record) {
      return bodyMassIndex(record.height, record.weight);
    }));

    GENDERS.forEach(function (gender) {
      var count = records.filter(function (record) {
        return record.gender === gender;
      }).length;
      var row = document.querySelector('[data-gender="' + gender + '"]');
      row.querySelector(".bar-count").textContent = String(count);
      var percent = records.length ? (count / records.length) * 100 : 0;
      row.querySelector(".bar-fill").style.width = percent + "%";
    });

    var hasRows = records.length > 0;
    emptyState.hidden = hasRows;
    recordsTable.hidden = !hasRows;
    exportButton.disabled = !hasRows;
    clearButton.disabled = !hasRows;

    recordsBody.replaceChildren();
    records.forEach(function (record) {
      recordsBody.appendChild(buildRow(record));
    });
  }

  function buildRow(record) {
    var bmi = bodyMassIndex(record.height, record.weight);
    var row = document.createElement("tr");
    row.appendChild(cell(formatId(record.n), "num"));
    row.appendChild(cell(record.gender));
    row.appendChild(cell(String(record.age), "num"));
    row.appendChild(cell(formatMeasure(record.height), "num"));
    row.appendChild(cell(formatMeasure(record.weight), "num"));

    var bmiCell = document.createElement("td");
    bmiCell.className = "num";
    var value = document.createElement("span");
    value.textContent = bmi.toFixed(1);
    var band = document.createElement("span");
    band.className = "band";
    band.textContent = bmiBand(bmi);
    bmiCell.appendChild(value);
    bmiCell.appendChild(band);
    row.appendChild(bmiCell);

    row.appendChild(cell(formatWhen(record.at)));

    var action = document.createElement("td");
    var remove = document.createElement("button");
    remove.type = "button";
    remove.className = "link-button";
    remove.setAttribute("data-id", String(record.n));
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", "Remove " + formatId(record.n));
    action.appendChild(remove);
    row.appendChild(action);
    return row;
  }

  function cell(text, className) {
    var item = document.createElement("td");
    if (className) item.className = className;
    item.textContent = text;
    return item;
  }

  function exportCsv() {
    if (!records.length) return;
    var lines = ["id,gender,age,height_cm,weight_kg,bmi,recorded_at"];
    records.forEach(function (record) {
      lines.push([
        formatId(record.n),
        csvEscape(record.gender),
        record.age,
        record.height,
        record.weight,
        bodyMassIndex(record.height, record.weight).toFixed(1),
        record.at
      ].join(","));
    });
    var blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "student-body-measures.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatus("CSV downloaded.");
  }

  function csvEscape(value) {
    var text = String(value);
    if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function loadRecords() {
    try {
      var parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isRecord);
    } catch (error) {
      return [];
    }
  }

  function saveRecords() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  }

  function isRecord(item) {
    return !!item
      && isFinite(item.n)
      && GENDERS.indexOf(item.gender) !== -1
      && isFinite(item.age)
      && isFinite(item.height)
      && isFinite(item.weight)
      && typeof item.at === "string";
  }

  function nextNumber(list) {
    return list.reduce(function (max, record) {
      return Math.max(max, Number(record.n));
    }, 0) + 1;
  }

  function bodyMassIndex(heightCm, weightKg) {
    var metres = heightCm / 100;
    return weightKg / (metres * metres);
  }

  function bmiBand(value) {
    if (value < 18.5) return "Underweight";
    if (value < 25) return "Healthy range";
    if (value < 30) return "Overweight";
    return "Obese";
  }

  function average(list, pick) {
    if (!list.length) return null;
    var total = list.reduce(function (sum, record) {
      return sum + pick(record);
    }, 0);
    return total / list.length;
  }

  function formatAverage(value) {
    if (value == null) return "\u2014";
    return value.toLocaleString("en-GB", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    });
  }

  function formatMeasure(value) {
    return Number(value).toLocaleString("en-GB", { maximumFractionDigits: 1 });
  }

  function formatId(n) {
    return "S-" + String(n).padStart(3, "0");
  }

  function formatWhen(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return iso;
    return date.toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function setStatus(message) {
    statusNode.textContent = message;
  }
})();
