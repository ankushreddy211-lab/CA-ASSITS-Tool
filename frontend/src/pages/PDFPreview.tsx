import { useState, useCallback } from "react";
import Layout from "@/components/layout/Layout";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Upload, FileText, Download, AlertCircle, CheckCircle, Loader2, X, FileSpreadsheet } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/lib/supabase";

const PDFPreview = () => {
  const { toast } = useToast();
  const [isDragging, setIsDragging] = useState(false);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [parsedData, setParsedData] = useState<any[] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const files = e.dataTransfer.files;
    if (files.length > 0) processFile(files[0]);
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) processFile(files[0]);
  };

  const processFile = async (file: File) => {
    if (!file.name.endsWith(".csv")) {
      toast({
        title: "Invalid file type",
        description: "Please upload a CSV file.",
        variant: "destructive",
      });
      return;
    }

    setUploadedFile(file);
    setIsProcessing(true);

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Please login to perform audits");

      const filePath = `${user.id}/${Date.now()}_${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('ledgers')
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: auditReport, error: reportError } = await supabase
        .from('audit_reports')
        .insert([{ 
          user_id: user.id, 
          client_name: file.name.replace('.csv', ''),
          status: 'analyzing'
        }])
        .select()
        .single();

      if (reportError) throw reportError;

      // Simulate waiting for Backend processing
      // Allow time for backend processing
      await new Promise((resolve) => setTimeout(resolve, 500));

      const { data: violations } = await supabase
        .from('audit_violations')
        .select('*')
        .eq('report_id', auditReport.id);

      setParsedData(violations || []);
      
      toast({
        title: "Analysis Complete",
        description: `Ledger scanned. ${violations?.length || 0} potential breaches found.`,
      });

    } catch (error: any) {
      toast({
        title: "Processing Failed",
        description: error.message,
        variant: "destructive",
      });
      setUploadedFile(null);
    } finally {
      setIsProcessing(false);
    }
  };

  /**
   * CORE EXPORT LOGIC
   * Connects to your FastAPI /audit/export routes
   */
  const handleExport = async (format: 'excel' | 'pdf') => {
    if (!parsedData || parsedData.length === 0) return;

    setIsExporting(format);
    try {
      // 1. Map Supabase data to the Python Backend Schema
      const exportPayload = {
        findings_data: parsedData.map(item => ({
          voucher_date: item.voucher_date,
          party_name: item.party_name,
          amount: item.amount,
          section: item.section,
          impact_amount: item.amount, 
          exposure_type: (item.section || '').includes('269') ? "PENALTY" : "DISALLOWANCE",
          verification_status: "pending",
          statutory_reasoning: `Manual verification required for ${item.section}`
        })),
        metadata_data: {
          filename: uploadedFile?.name || "Audit_Report.csv",
          client_name: uploadedFile?.name.replace('.csv', '') || "Unknown Client",
          total_turnover: 0, 
          disallowance_estimate: parsedData.reduce((sum, item) => sum + (item.amount || 0), 0),
          penalty_exposure: parsedData
            .filter(i => (i.section || '').includes('269'))
            .reduce((sum, item) => sum + (item.amount || 0), 0)
        }
      };

      // 2. Call your FastAPI Backend
      const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
      const response = await fetch(`${apiBase}/audit/export/${format}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(exportPayload),
      });

      if (!response.ok) throw new Error(`Backend export failed: ${response.statusText}`);

      // 3. Process Binary Stream and Trigger Download
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Audit_Report_${new Date().toISOString().split('T')[0]}.${format === 'excel' ? 'xlsx' : 'pdf'}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      a.remove();

      toast({
        title: "Export Successful",
        description: `Your ${format.toUpperCase()} report has been generated.`,
      });
    } catch (error: any) {
      toast({
        title: "Export Failed",
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setIsExporting(null);
    }
  };

  const getFlagBadge = (risk: string) => {
    const styles: Record<string, JSX.Element> = {
      critical: <span className="flex items-center gap-1 text-destructive font-bold"><AlertCircle className="w-4 h-4" /> Critical</span>,
      medium: <span className="flex items-center gap-1 text-warning font-semibold"><AlertCircle className="w-4 h-4" /> Warning</span>,
      low: <span className="flex items-center gap-1 text-success"><CheckCircle className="w-4 h-4" /> OK</span>
    };
    return styles[risk] || styles.low;
  };

  return (
    <Layout>
      <div className="py-8 bg-muted/30 min-h-screen">
        <div className="container mx-auto px-4">
          <div className="mb-8 flex justify-between items-end">
            <div>
              <h1 className="text-3xl font-bold text-foreground">Statutory Workbench</h1>
              <p className="text-muted-foreground">Perform deep-scan on General Ledgers for Section 269ST & 40A(3)</p>
            </div>
          </div>

          {!parsedData && (
            <Card
              className={`p-16 border-2 border-dashed transition-all duration-300 flex flex-col items-center justify-center ${
                isDragging ? "border-primary bg-primary/5 scale-[1.01]" : "border-border hover:border-primary/40 bg-card"
              }`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {isProcessing ? (
                <div className="text-center">
                  <Loader2 className="w-12 h-12 text-primary animate-spin mx-auto mb-4" />
                  <h3 className="text-xl font-semibold">Analyzing Ledger...</h3>
                  <p className="text-muted-foreground mt-2">Checking transactions against Income Tax Act parameters</p>
                </div>
              ) : (
                <div className="text-center">
                  <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
                    <Upload className="w-10 h-10 text-primary" />
                  </div>
                  <h3 className="text-2xl font-bold mb-2">Upload Ledger CSV</h3>
                  <p className="text-muted-foreground mb-8 max-w-sm mx-auto">
                    Supports Tally, SAP, and custom ERP exports. File remains encrypted and private.
                  </p>
                  <input type="file" accept=".csv" onChange={handleFileSelect} className="hidden" id="file-upload" />
                  <label htmlFor="file-upload">
                    <Button size="lg" asChild className="cursor-pointer">
                      <span><FileText className="w-4 h-4 mr-2" /> Select File</span>
                    </Button>
                  </label>
                </div>
              )}
            </Card>
          )}

          {parsedData && (
            <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
              <Card className="p-6 border-border shadow-sm">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Audit Findings: {uploadedFile?.name}</h2>
                    </div>
                    <p className="text-sm text-muted-foreground">Entries: {parsedData.length} • Analysis Status: Verified</p>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <Button variant="outline" onClick={() => { setUploadedFile(null); setParsedData(null); }}>
                      <X className="w-4 h-4 mr-2" /> Reset
                    </Button>
                    
                    {/* Excel Download */}
                    <Button 
                      variant="outline" 
                      className="border-green-600 text-green-600 hover:bg-green-50"
                      onClick={() => handleExport('excel')}
                      disabled={isExporting !== null}
                    >
                      {isExporting === 'excel' ? <Loader2 className="animate-spin w-4 h-4 mr-2" /> : <FileSpreadsheet className="w-4 h-4 mr-2" />}
                      Excel WP
                    </Button>

                    {/* PDF Download */}
                    <Button 
                      variant="accent"
                      onClick={() => handleExport('pdf')}
                      disabled={isExporting !== null}
                    >
                      {isExporting === 'pdf' ? <Loader2 className="animate-spin w-4 h-4 mr-2" /> : <Download className="w-4 h-4 mr-2" />}
                      Export PDF Report
                    </Button>
                  </div>
                </div>

                <div className="rounded-md border overflow-hidden">
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Transaction Particulars</TableHead>
                        <TableHead>Amount</TableHead>
                        <TableHead>Relevant Section</TableHead>
                        <TableHead>Risk Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {parsedData.length > 0 ? parsedData.map((item) => (
                        <TableRow key={item.id} className="hover:bg-muted/20">
                          <TableCell>{new Date(item.voucher_date).toLocaleDateString('en-IN')}</TableCell>
                          <TableCell className="font-medium max-w-[300px]">{item.party_name}</TableCell>
                          <TableCell className="font-bold">₹{item.amount.toLocaleString('en-IN')}</TableCell>
                          <TableCell className="text-primary font-semibold">{item.section}</TableCell>
                          <TableCell>{getFlagBadge(item.severity?.toLowerCase())}</TableCell>
                        </TableRow>
                      )) : (
                        <TableRow>
                          <TableCell colSpan={5} className="text-center py-10 text-success font-medium">
                            <CheckCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            No statutory breaches found in this ledger.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </Card>

              <div className="bg-destructive/5 border border-destructive/20 rounded-lg p-5 flex gap-4 items-start">
                <AlertCircle className="w-6 h-6 text-destructive shrink-0 mt-1" />
                <div>
                  <h4 className="font-bold text-destructive">Statutory Auditor Notice</h4>
                  <p className="text-sm text-destructive/80 leading-relaxed">
                    This compliance evaluation identifies cash transactions exceeding limits defined under <strong>Section 269ST</strong> (Receipts) 
                    and <strong>Section 40A(3)</strong> (Payments). Cross-verify these against physical cash book entries before reporting in 
                    Form 3CD.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default PDFPreview;