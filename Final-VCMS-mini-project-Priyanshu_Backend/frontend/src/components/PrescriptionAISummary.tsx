import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import openaiService from "@/services/openaiService";
import { Sparkles, Loader2, CheckCircle2, AlertCircle, Languages, Clock, AlertTriangle, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface PrescriptionSummaryProps {
  medications: any[];
  diagnosis: string;
  treatmentPlan: string;
  followUpRecommendations: string;
}

interface SummaryState {
  summary: string;
  keyPoints: string[];
  recommendations: string[];
  detailedInstructions?: string;
  sideEffects?: string[];
  precautions?: string[];
  language?: string;
}

export const PrescriptionAISummary = ({
  medications,
  diagnosis,
  treatmentPlan,
  followUpRecommendations,
}: PrescriptionSummaryProps) => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [summaryData, setSummaryData] = useState<SummaryState | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [selectedLanguage, setSelectedLanguage] = useState("english");

  const handleGenerateSummary = async () => {
    try {
      setLoading(true);
      setSummaryError(null);
      console.log(`[Summary Component] Generating summary with selected language: ${selectedLanguage}`);
      
      const result = await openaiService.summarizePrescription(
        medications,
        diagnosis,
        treatmentPlan,
        followUpRecommendations,
        selectedLanguage
      );
      
      console.log(`[Summary Component] Summary generated, response language: ${result.language || 'undefined'}`);
      console.log(`[Summary Component] Summary text (first 100 chars): "${result.summary?.substring(0, 100) || 'N/A'}"`);
      
      setSummaryData({...result, language: selectedLanguage});
      setExpanded(true);
      toast({
        title: "Summary Generated",
        description: `AI has analyzed your prescription in ${selectedLanguage === 'hindi' ? 'हिंदी' : selectedLanguage === 'gujarati' ? 'ગુજરાતી' : 'English'}.`,
      });
    } catch (error) {
      console.error("Summary error:", error);
      setSummaryError(error instanceof Error ? error.message : "Could not generate summary. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Language Selection */}
      <div className="flex gap-3 items-center">
        <div className="flex-1">
          <label className="text-xs font-semibold text-slate-700 mb-2 flex items-center gap-2">
            <Languages className="h-4 w-4 text-sky-600" />
            Select Language
          </label>
          <Select value={selectedLanguage} onValueChange={setSelectedLanguage} disabled={loading}>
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

      <Button
        onClick={handleGenerateSummary}
        disabled={loading}
        className="w-full gap-2 bg-sky-500 hover:bg-sky-600 text-white"
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Generating Detailed Summary...
          </>
        ) : summaryData ? (
          <>
            <CheckCircle2 className="h-4 w-4" />
            Summary Ready
          </>
        ) : (
          <>
            <Sparkles className="h-4 w-4" />
            Generate Detailed AI Summary
          </>
        )}
      </Button>

      {summaryError && (
        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0 text-red-500" />
          <div>
            <p className="font-semibold">Could not generate summary</p>
            <p className="mt-1 text-xs text-red-600/80">{summaryError}</p>
          </div>
        </div>
      )}

      {summaryData && (
        <Card className="border-2 border-sky-200 bg-gradient-to-br from-sky-50 to-cyan-50">
          <CardHeader className="pb-3 border-b border-sky-200">
            <div className="flex items-start justify-between">
              <CardTitle className="text-base flex items-center gap-2 text-sky-700">
                <Sparkles className="h-5 w-5 text-sky-600" />
                Treatment Guide
              </CardTitle>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setExpanded(!expanded)}
                  className="text-sky-600 hover:text-sky-700 hover:bg-sky-100"
                >
                  {expanded ? "−" : "+"}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSummaryData(null);
                    setSummaryError(null);
                    setExpanded(true);
                  }}
                  className="text-sky-600 hover:text-sky-700 hover:bg-sky-100"
                  title="Close AI Summary"
                  aria-label="Close AI Summary"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardHeader>

          <CardContent className="pt-4 space-y-4">
            {expanded && (
              <>
                {/* Main Summary */}
                <div className="bg-white rounded-lg border border-sky-100 p-4">
                  <h4 className="text-sm font-bold text-sky-700 mb-2">📋 Overview</h4>
                  <p className="text-sm leading-relaxed text-slate-700">
                    {summaryData.summary}
                  </p>
                </div>

                {/* Detailed Instructions - HIDDEN per user request */}
                {/* User only wants: Summary, Medication Details, Recommendations */}

                {/* Key Points */}
                {summaryData.keyPoints.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold text-sky-700 mb-3 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-sky-600"></span>
                      💊 Medication Details
                    </h4>
                    <div className="space-y-2">
                      {summaryData.keyPoints.map((point, idx) => (
                        <div key={idx} className="flex gap-3 bg-white rounded-lg border border-sky-100 p-3">
                          <CheckCircle2 className="h-5 w-5 text-sky-600 flex-shrink-0 mt-0.5" />
                          <span className="text-sm text-slate-700">{point}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Side Effects - Only show if AI-powered and contains specific medication info */}
                {summaryData.sideEffects && summaryData.sideEffects.length > 0 && !summaryData.sideEffects[0]?.includes('Mild nausea') && (
                  <div>
                    <h4 className="text-sm font-semibold text-orange-700 mb-3 flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-orange-600" />
                      ⚠️ Medication-Specific Side Effects
                    </h4>
                    <div className="space-y-2">
                      {summaryData.sideEffects.map((effect, idx) => (
                        <div key={idx} className="flex gap-3 bg-orange-50 rounded-lg border border-orange-200 p-3">
                          <AlertCircle className="h-5 w-5 text-orange-600 flex-shrink-0 mt-0.5" />
                          <span className="text-sm text-slate-700">{effect}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Precautions - Only show if AI-powered and medication-specific */}
                {summaryData.precautions && summaryData.precautions.length > 0 && !summaryData.precautions[0]?.includes('Do NOT stop') && (
                  <div>
                    <h4 className="text-sm font-semibold text-red-700 mb-3 flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-red-600" />
                      🚨 Medication-Specific Precautions
                    </h4>
                    <div className="space-y-2">
                      {summaryData.precautions.map((precaution, idx) => (
                        <div key={idx} className="flex gap-3 bg-red-50 rounded-lg border border-red-200 p-3">
                          <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
                          <span className="text-sm text-slate-700">{precaution}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recommendations */}
                {summaryData.recommendations && summaryData.recommendations.length > 0 && (
                  <div>
                    <h4 className="text-sm font-semibold text-cyan-700 mb-3 flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-cyan-600"></span>
                      ✅ Recommendations
                    </h4>
                    <div className="space-y-2">
                      {summaryData.recommendations.map((rec, idx) => (
                        <div key={idx} className="flex gap-3 bg-white rounded-lg border border-cyan-100 p-3">
                          <CheckCircle2 className="h-5 w-5 text-cyan-600 flex-shrink-0 mt-0.5" />
                          <span className="text-sm text-slate-700">{rec}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex gap-2 pt-3 mt-3 border-t border-sky-100">
                  <Badge className="bg-sky-100 text-sky-700">
                    <Sparkles className="h-3 w-3 mr-1" />
                    AI Generated
                  </Badge>
                  <Badge variant="outline" className="text-sky-600">
                    For Information Only
                  </Badge>
                  {summaryData.language && (
                    <Badge className="bg-cyan-100 text-cyan-700">
                      <Languages className="h-3 w-3 mr-1" />
                      {summaryData.language === 'hindi' ? 'हिंदी' : summaryData.language === 'gujarati' ? 'ગુજરાતી' : 'English'}
                    </Badge>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default PrescriptionAISummary;
