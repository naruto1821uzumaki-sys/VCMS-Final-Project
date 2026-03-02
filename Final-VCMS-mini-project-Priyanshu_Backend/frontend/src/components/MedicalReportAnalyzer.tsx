import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import openaiService from "@/services/openaiService";
import { FileText, Upload, Loader2, Download, X, AlertCircle, Brain, CheckCircle2, Clock, Plus, Languages, AlertTriangle, Sparkles } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { jsPDF } from "jspdf";

interface ReportAnalysis {
  fileName: string;
  fileSize: string;
  sourceFile?: File;
  extractedText: string;
  analysis: {
    summary: string;
    keyPoints: string[];
    recommendations: string[];
    detailedInstructions?: string;
    sideEffects?: string[];
    precautions?: string[];
    aiPowered?: boolean;
  };
  isMedical: boolean;
  analyzedAt: string;
  language?: string;
}

interface QueueItem {
  file: File;
  status: "pending" | "extracting" | "analyzing" | "done" | "error";
  error?: string;
  result?: ReportAnalysis;
}

// Heuristic: check if extracted text looks like medical content
const isMedicalContent = (text: string): boolean => {
  const t = text.toLowerCase();
  const medicalKeywords = [
    "patient", "diagnosis", "prescription", "mg", "dosage", "doctor", "dr.",
    "hospital", "clinic", "blood", "test", "report", "lab", "result",
    "hemoglobin", "glucose", "cholesterol", "bp", "ecg", "mri", "ct scan",
    "x-ray", "ultrasound", "biopsy", "symptom", "treatment", "medicine",
    "tablet", "injection", "surgery", "medical", "health", "disease",
    "infection", "inflammation", "fever", "pain", "weight", "height", "bmi",
    "platelet", "wbc", "rbc", "urine", "serum", "creatinine", "thyroid",
  ];
  const matchCount = medicalKeywords.filter((kw) => t.includes(kw)).length;
  return matchCount >= 2;
};

export const MedicalReportAnalyzer = () => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [processing, setProcessing] = useState(false);
  const [viewingResult, setViewingResult] = useState<ReportAnalysis | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState("english");
  const [previewFile, setPreviewFile] = useState<{ url: string; name: string; type: string } | null>(null);

  const validateFile = (file: File): string | null => {
    const allowedTypes = ["image/jpeg", "image/png", "image/jpg", "application/pdf"];
    if (!allowedTypes.includes(file.type)) return "Only JPG, PNG or PDF allowed.";
    if (file.size > 10 * 1024 * 1024) return "File must be under 10 MB.";
    return null;
  };

  const addFiles = (files: FileList | File[]) => {
    const arr = Array.from(files);
    const newItems: QueueItem[] = [];
    for (const file of arr) {
      const err = validateFile(file);
      if (err) {
        toast({ title: `Skipped: ${file.name}`, description: err, variant: "destructive" });
        continue;
      }
      // Avoid exact duplicates in queue
      const alreadyIn = queue.some((q) => q.file.name === file.name && q.file.size === file.size);
      if (!alreadyIn) newItems.push({ file, status: "pending" });
    }
    if (newItems.length) setQueue((prev) => [...prev, ...newItems]);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) addFiles(e.target.files);
    e.target.value = ""; // allow selecting same file again
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files) addFiles(e.dataTransfer.files);
  };

  const removeFromQueue = (idx: number) => {
    setQueue((prev) => prev.filter((_, i) => i !== idx));
  };

  const openUploadedFile = (file: File) => {
    if (previewFile?.url) {
      URL.revokeObjectURL(previewFile.url);
    }
    const url = URL.createObjectURL(file);
    setPreviewFile({
      url,
      name: file.name,
      type: file.type,
    });
  };

  const closePreview = () => {
    if (previewFile?.url) {
      URL.revokeObjectURL(previewFile.url);
    }
    setPreviewFile(null);
  };

  useEffect(() => {
    return () => {
      if (previewFile?.url) {
        URL.revokeObjectURL(previewFile.url);
      }
    };
  }, [previewFile]);

  const analyzeAll = async () => {
    const candidates = queue.filter((q) => q.status === "pending" || q.status === "error" || q.status === "done");
    if (!candidates.length) {
      toast({ title: "Nothing to analyze", description: "Add files first." });
      return;
    }

    setProcessing(true);
    let lastResult: ReportAnalysis | null = null;

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (item.status !== "pending" && item.status !== "error" && item.status !== "done") continue;

      // Mark extracting
      setQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "extracting" } : q));

      try {
        console.log(`[Analyze] Starting extract for: ${item.file.name}`);
        const extractedText = await openaiService.extractTextFromImage(item.file, selectedLanguage);
        console.log(`[Analyze] Extracted text length: ${extractedText?.length || 0}`);

        if (!extractedText || extractedText.trim().length < 5) {
          setQueue((prev) => prev.map((q, idx) => idx === i
            ? { ...q, status: "error", error: "No readable text found. Ensure clear scan or selectable PDF text." }
            : q));
          continue;
        }

        // Medical content gate
        const medical = isMedicalContent(extractedText);
        console.log(`[Analyze] Medical content: ${medical}`);

        // Mark analyzing
        setQueue((prev) => prev.map((q, idx) => idx === i ? { ...q, status: "analyzing" } : q));

        console.log(`[Analyze] Starting analysis for: ${item.file.name}`);
        const analysisResult = await openaiService.analyzeReport(extractedText, selectedLanguage);
        console.log(`[Analyze] Analysis result received:`, analysisResult);

        const normalizedAnalysis = {
          summary: (analysisResult?.summary || "No summary generated. Please review extracted text.").trim(),
          keyPoints: Array.isArray(analysisResult?.keyPoints)
            ? analysisResult.keyPoints.filter(Boolean)
            : [],
          recommendations: Array.isArray(analysisResult?.recommendations)
            ? analysisResult.recommendations.filter(Boolean)
            : [],
          detailedInstructions: analysisResult?.detailedInstructions || "",
          sideEffects: Array.isArray(analysisResult?.sideEffects)
            ? analysisResult.sideEffects.filter(Boolean)
            : [],
          precautions: Array.isArray(analysisResult?.precautions)
            ? analysisResult.precautions.filter(Boolean)
            : [],
          aiPowered: analysisResult?.aiPowered,
        };

        const result: ReportAnalysis = {
          fileName: item.file.name,
          fileSize: (item.file.size / 1024 / 1024).toFixed(2) + " MB",
          sourceFile: item.file,
          extractedText,
          analysis: normalizedAnalysis,
          isMedical: medical,
          analyzedAt: new Date().toLocaleString(),
          language: selectedLanguage,
        };

        // Store the last result to open in dialog
        lastResult = result;

        console.log(`[Analyze] Result object created, status: done`);
        setQueue((prev) => prev.map((q, idx) => idx === i
          ? { ...q, status: "done", result }
          : q));

      } catch (err: any) {
        console.error(`[Analyze] Error during analysis:`, err);
        setQueue((prev) => prev.map((q, idx) => idx === i
          ? { ...q, status: "error", error: err.message || "Analysis failed." }
          : q));
      }
    }

    setProcessing(false);
    
    // Open dialog with the last result after a short delay to ensure queue has updated
    if (lastResult) {
      console.log(`[Analyze] lastResult is set:`, {
        fileName: lastResult.fileName,
        extractedTextLength: lastResult.extractedText?.length,
        summary: lastResult.analysis.summary?.substring(0, 50),
        isMedical: lastResult.isMedical,
      });
      setTimeout(() => {
        console.log(`[Analyze] Auto-opening result dialog with result:`, lastResult);
        setViewingResult(lastResult);
        toast({
          title: "✨ Analysis Ready!",
          description: "Your AI analysis report is now displayed below.",
        });
      }, 300);
    } else {
      console.log(`[Analyze] No lastResult to display`);
      toast({ title: "Analysis complete", description: "All reports processed." });
    }
  };

  const sanitizePdfText = (value?: string) => {
    if (!value) return "";
    return value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/\uFFFD/g, "")
      .trim();
  };

  const escapeHtml = (value?: string) => {
    const safe = sanitizePdfText(value);
    return safe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  };

  const handleDownload = async (result: ReportAnalysis) => {
    const baseName = result.fileName.replace(/\.[^.]+$/, "") || "report";
    const doc = new jsPDF({ unit: "pt", format: "a4" });

    const listHtml = (items?: string[]) => {
      if (!items?.length) return "";
      return `<ul style="margin: 6px 0 14px 18px; padding: 0;">${items
        .map((item) => `<li style="margin: 0 0 6px 0;">${escapeHtml(item)}</li>`)
        .join("")}</ul>`;
    };

    const container = document.createElement("div");
    container.style.width = "760px";
    container.style.padding = "20px";
    container.style.position = "fixed";
    container.style.left = "0";
    container.style.top = "0";
    container.style.opacity = "0";
    container.style.pointerEvents = "none";
    container.style.zIndex = "-1";
    container.style.background = "#ffffff";
    container.style.color = "#111827";
    container.style.fontFamily = "Noto Sans Devanagari, Nirmala UI, Mangal, Arial Unicode MS, Arial, sans-serif";
    container.style.fontSize = "13px";
    container.style.lineHeight = "1.5";

    container.innerHTML = `
      <h1 style="font-size: 24px; margin: 0 0 10px 0;">Medical Report Analysis</h1>
      <p style="margin: 0 0 4px 0;"><strong>File:</strong> ${escapeHtml(result.fileName)}</p>
      <p style="margin: 0 0 4px 0;"><strong>Analyzed At:</strong> ${escapeHtml(result.analyzedAt)}</p>
      <p style="margin: 0 0 16px 0;"><strong>Medical Content:</strong> ${result.isMedical ? "Yes" : "Non-medical / unclear"}</p>

      <h2 style="font-size: 18px; margin: 0 0 6px 0;">Summary</h2>
      <p style="margin: 0 0 14px 0; white-space: pre-wrap;">${escapeHtml(result.analysis.summary || "No summary available.")}</p>

      ${result.analysis.detailedInstructions?.trim()
        ? `<h2 style="font-size: 18px; margin: 0 0 6px 0;">Easy Step-by-Step Guide</h2>
           <p style="margin: 0 0 14px 0; white-space: pre-wrap;">${escapeHtml(result.analysis.detailedInstructions)}</p>`
        : ""}

      ${result.analysis.keyPoints?.length
        ? `<h2 style="font-size: 18px; margin: 0 0 6px 0;">Key Findings</h2>${listHtml(result.analysis.keyPoints)}`
        : ""}

      ${result.analysis.recommendations?.length
        ? `<h2 style="font-size: 18px; margin: 0 0 6px 0;">Recommendations</h2>${listHtml(result.analysis.recommendations)}`
        : ""}

      ${result.analysis.sideEffects?.length
        ? `<h2 style="font-size: 18px; margin: 0 0 6px 0;">Possible Side Effects</h2>${listHtml(result.analysis.sideEffects)}`
        : ""}

      ${result.analysis.precautions?.length
        ? `<h2 style="font-size: 18px; margin: 0 0 6px 0;">Precautions</h2>${listHtml(result.analysis.precautions)}`
        : ""}

      <p style="margin: 20px 0 0 0; font-size: 11px; color: #6b7280;">
        Disclaimer: AI-generated analysis. Always consult a qualified medical professional.
      </p>
    `;

    document.body.appendChild(container);

    try {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => resolve());
      });

      await new Promise<void>((resolve) => {
        (doc as any).html(container, {
          margin: [24, 24, 24, 24],
          autoPaging: "text",
          width: 760,
          windowWidth: 760,
          html2canvas: {
            scale: 1.5,
            useCORS: true,
            backgroundColor: "#ffffff",
          },
          callback: (pdfDoc: jsPDF) => {
            pdfDoc.save(`${baseName}-analysis.pdf`);
            resolve();
          },
        });
      });
    } catch (error) {
      console.error("PDF generation failed:", error);
      toast({
        title: "Download failed",
        description: "Could not generate PDF. Please try again.",
        variant: "destructive",
      });
    } finally {
      document.body.removeChild(container);
    }
  };

  const handleDownloadOriginalFile = (result: ReportAnalysis) => {
    if (!result.sourceFile) {
      toast({
        title: "Original file not available",
        description: "Please upload the report again to download the original file.",
        variant: "destructive",
      });
      return;
    }

    const url = URL.createObjectURL(result.sourceFile);
    const el = document.createElement("a");
    el.href = url;
    el.download = result.sourceFile.name;
    el.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const pendingCount = queue.filter((q) => q.status === "pending" || q.status === "error").length;
  const doneCount = queue.filter((q) => q.status === "done").length;

  return (
    <>
      <div className="p-5 space-y-5">
        {/* Drop Zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-2xl p-8 transition-all cursor-pointer group ${
            isDragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/60 hover:bg-accent/30"
          }`}
          onClick={() => fileInputRef.current?.click()}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            onChange={handleFileInput}
            className="hidden"
            accept=".jpg,.jpeg,.png,.pdf"
          />
          <div className="flex flex-col items-center justify-center gap-3">
            <div className={`h-14 w-14 rounded-2xl flex items-center justify-center transition-colors ${
              isDragOver ? "bg-primary/20" : "bg-primary/10 group-hover:bg-primary/20"
            }`}>
              <Upload className="h-7 w-7 text-primary" />
            </div>
            <div className="text-center">
              <p className="font-semibold text-foreground">Click to upload or drag &amp; drop</p>
              <p className="text-sm text-muted-foreground mt-0.5">JPG, PNG or PDF - max 10 MB each - multiple files supported</p>
            </div>
          </div>
        </div>

        {/* File Queue */}
        {queue.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-foreground">
                Files ({queue.length}) - {doneCount} analyzed
              </p>
              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground h-7"
                onClick={() => setQueue([])}
                disabled={processing}
              >
                Clear all
              </Button>
            </div>
            {queue.map((item, idx) => (
              <div key={idx} className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors ${
                item.status === "done" ? "border-green-200 bg-green-50/50" :
                item.status === "error" ? "border-red-200 bg-red-50/50" :
                item.status === "extracting" || item.status === "analyzing" ? "border-primary/20 bg-primary/5" :
                "border-border bg-muted/20"
              }`}>
                <div className="h-8 w-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-white border border-border">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{item.file.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(item.file.size / 1024 / 1024).toFixed(2)} MB
                    {item.status === "extracting" && " - Extracting text..."}
                    {item.status === "analyzing" && " - AI analyzing..."}
                    {item.status === "done" && ` - Done ${item.result?.isMedical ? "Medical" : "Non-medical"}`}
                    {item.status === "error" && ` - Error: ${item.error}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-slate-600 hover:bg-slate-100"
                    onClick={() => openUploadedFile(item.file)}
                    title={item.file.type === "application/pdf" ? "Open PDF" : "Open file"}
                  >
                    {item.file.type === "application/pdf" ? "Open PDF" : "Open"}
                  </Button>
                  {(item.status === "extracting" || item.status === "analyzing") && (
                    <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  )}
                  {item.status === "done" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-primary hover:bg-primary/10"
                      onClick={() => { setViewingResult(item.result!); }}
                    >
                      View
                    </Button>
                  )}
                  {item.status === "error" && pendingCount > 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-amber-600"
                      onClick={() => setQueue((prev) => prev.map((q, i) => i === idx ? { ...q, status: "pending", error: undefined } : q))}
                    >
                      Retry
                    </Button>
                  )}
                  <button
                    disabled={item.status === "extracting" || item.status === "analyzing"}
                    onClick={() => removeFromQueue(idx)}
                    className="h-7 w-7 rounded-lg flex items-center justify-center hover:bg-destructive/10 hover:border-destructive/30 border border-transparent transition-colors disabled:opacity-30"
                    title="Remove report from queue"
                    aria-label="Remove report from analysis queue"
                  >
                    <X className="h-3.5 w-3.5 text-muted-foreground" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Language Selection - Above Analyze Button */}
        <div className="flex gap-3 items-center">
          <div className="flex-1">
            <label className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-2">
              <Languages className="h-4 w-4 text-sky-600" />
              Report Language
            </label>
            <Select
              value={selectedLanguage}
              onValueChange={(language) => {
                setSelectedLanguage(language);
                setViewingResult(null);
                setQueue((prev) => prev.map((q) =>
                  q.status === "done"
                    ? { ...q, status: "pending", error: undefined }
                    : q
                ));
              }}
              disabled={processing}
            >
              <SelectTrigger className="border-sky-200">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="english">🇬🇧 English</SelectItem>
                <SelectItem value="hindi">🇮🇳 हिंदी (Hindi)</SelectItem>
                <SelectItem value="gujarati">🇮🇳 ગુજરાતી (Gujarati)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Analyze Button - More Attention Grabbing */}
        <Button
          onClick={analyzeAll}
          disabled={processing || pendingCount === 0}
          className="w-full bg-gradient-to-r from-sky-500 via-sky-600 to-cyan-600 hover:from-sky-600 hover:via-sky-700 hover:to-cyan-700 text-white font-bold text-lg h-14 rounded-xl shadow-lg hover:shadow-xl transition-all transform hover:scale-105"
          size="lg"
        >
          {processing ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              <span className="text-base font-bold">Analyzing...</span>
            </>
          ) : pendingCount > 0 ? (
            <>
              <Sparkles className="h-5 w-5 mr-2 animate-pulse" />
              <span className="text-base font-bold">✨ Analyze Reports with AI</span>
            </>
          ) : (
            <>
              <Brain className="h-5 w-5 mr-2" />
              <span className="text-base font-bold">Analyze Reports</span>
            </>
          )}
        </Button>

        {/* Info Box */}
        <div className="flex gap-3 rounded-xl border border-sky-200/60 bg-sky-50/60 px-4 py-3">
          <AlertCircle className="h-4 w-4 text-sky-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-sky-700 leading-relaxed">
            AI analysis is for informational purposes only. Always consult your doctor for medical advice.
            Upload multiple reports at once - they will be processed one by one.
          </p>
        </div>
      </div>

      {/* ✅ INLINE RESULTS - Simplified like PrescriptionAISummary */}
      {viewingResult && (
        <div className="mt-8 space-y-3">
          {console.log('[Render] ViewingResult is rendering:', viewingResult)}
          <Card className="border-2 border-sky-200 bg-gradient-to-br from-sky-50 to-cyan-50">
            <CardHeader className="pb-3 border-b border-sky-200">
              <div className="flex items-start justify-between">
                <CardTitle className="text-base flex items-center gap-2 text-sky-700">
                  <Sparkles className="h-5 w-5 text-sky-600" />
                  Medical Analysis
                </CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setViewingResult(null)}
                  className="text-sky-600 hover:text-sky-700 hover:bg-sky-100"
                  title="Close Medical Analysis"
                  aria-label="Close Medical Analysis"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {!viewingResult.isMedical && (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
                  <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0 text-amber-500" />
                  <p>
                    Non-medical document detected. Upload lab reports, prescriptions, or imaging reports for best results.
                  </p>
                </div>
              )}

              {/* Summary */}
              <div className="bg-white rounded-lg border border-sky-100 p-4">
                <h4 className="text-sm font-bold text-sky-700 mb-2">📋 What this report is about</h4>
                <p className={`text-sm leading-relaxed text-slate-700 ${selectedLanguage === 'gujarati' || selectedLanguage === 'hindi' ? 'font-semibold' : ''}`}>
                  {viewingResult.analysis.summary}
                </p>
              </div>

              {/* Detailed Instructions - HIDDEN per user request */}
              {/* User only wants: Summary, Key Findings, Recommendations */}

              {/* Key Points */}
              {viewingResult.analysis.keyPoints.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-sky-700 mb-3 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-sky-600"></span>
                    💡 What this means
                  </h4>
                  <div className="space-y-2">
                    {viewingResult.analysis.keyPoints.map((point, idx) => (
                      <div key={idx} className="flex gap-3 bg-white rounded-lg border border-sky-100 p-3">
                        <CheckCircle2 className="h-5 w-5 text-sky-600 flex-shrink-0 mt-0.5" />
                        <span className={`text-sm text-slate-700 ${selectedLanguage === 'gujarati' || selectedLanguage === 'hindi' ? 'font-semibold' : ''}`}>{point}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Side Effects - Only show if medication-specific (not generic hardcoded) */}
              {viewingResult.analysis.sideEffects && viewingResult.analysis.sideEffects.length > 0 && !viewingResult.analysis.sideEffects[0]?.includes('Mild nausea') && (
                <div>
                  <h4 className="text-sm font-semibold text-orange-700 mb-3 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-orange-600" />
                    ⚠️ Medication-Specific Side Effects
                  </h4>
                  <div className="space-y-2">
                    {viewingResult.analysis.sideEffects.map((effect, idx) => (
                      <div key={idx} className="flex gap-3 bg-orange-50 rounded-lg border border-orange-200 p-3">
                        <AlertCircle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                        <span className={`text-sm text-slate-700 ${selectedLanguage === 'gujarati' || selectedLanguage === 'hindi' ? 'font-semibold' : ''}`}>{effect}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Precautions - Only show if medication-specific (not generic hardcoded) */}
              {viewingResult.analysis.precautions && viewingResult.analysis.precautions.length > 0 && !viewingResult.analysis.precautions[0]?.includes('Do NOT stop') && (
                <div>
                  <h4 className="text-sm font-semibold text-red-700 mb-3 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-red-600" />
                    🚨 Medication-Specific Precautions
                  </h4>
                  <div className="space-y-2">
                    {viewingResult.analysis.precautions.map((precaution, idx) => (
                      <div key={idx} className="flex gap-3 bg-red-50 rounded-lg border border-red-200 p-3">
                        <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                        <span className={`text-sm text-slate-700 ${selectedLanguage === 'gujarati' || selectedLanguage === 'hindi' ? 'font-semibold' : ''}`}>{precaution}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommendations */}
              {viewingResult.analysis.recommendations && viewingResult.analysis.recommendations.length > 0 && (
                <div>
                  <h4 className="text-sm font-semibold text-cyan-700 mb-3 flex items-center gap-2">
                    <span className="h-2 w-2 rounded-full bg-cyan-600"></span>
                    ✅ What to do now
                  </h4>
                  <div className="space-y-2">
                    {viewingResult.analysis.recommendations.map((rec, idx) => (
                      <div key={idx} className="flex gap-3 bg-white rounded-lg border border-cyan-100 p-3">
                        <CheckCircle2 className="h-5 w-5 text-cyan-600 flex-shrink-0 mt-0.5" />
                        <span className={`text-sm text-slate-700 ${selectedLanguage === 'gujarati' || selectedLanguage === 'hindi' ? 'font-semibold' : ''}`}>{rec}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Badges */}
              <div className="flex gap-2 pt-3 mt-3 border-t border-sky-100">
                <Badge className="bg-sky-100 text-sky-700">
                  <Sparkles className="h-3 w-3 mr-1" />
                  AI Generated
                </Badge>
                <Badge variant="outline" className="text-sky-600">
                  For Information Only
                </Badge>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button onClick={() => handleDownload(viewingResult)} className="w-full">
                  <Download className="h-4 w-4 mr-2" /> Download Analysis PDF
                </Button>
                <Button variant="outline" onClick={() => handleDownloadOriginalFile(viewingResult)} className="w-full">
                  <FileText className="h-4 w-4 mr-2" /> Download Original File
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
      <Dialog open={!!previewFile} onOpenChange={(open) => { if (!open) closePreview(); }}>
      <DialogContent className="max-w-5xl h-[88vh] p-0 overflow-hidden">
        <DialogHeader className="px-4 py-3 border-b border-slate-200">
          <DialogTitle className="text-sm font-semibold text-slate-900 truncate">
            {previewFile?.name || "Report Preview"}
          </DialogTitle>
        </DialogHeader>
        <div className="h-[calc(88vh-58px)] bg-slate-50">
          {previewFile?.type === "application/pdf" ? (
            <iframe
              src={previewFile.url}
              title={previewFile.name}
              className="w-full h-full"
            />
          ) : (
            <div className="w-full h-full overflow-auto flex items-start justify-center p-4">
              <img src={previewFile?.url} alt={previewFile?.name || "Uploaded report"} className="max-w-full h-auto rounded-lg border border-slate-200" />
            </div>
          )}
        </div>
      </DialogContent>
      </Dialog>
    </>
  );
};

export default MedicalReportAnalyzer;
