import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import Layout from "@/components/layout/Layout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Users, Search, Building2, ChevronRight, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

export default function Clients() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const [clients, setClients] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    pan_number: "",
    entity_type: "Private Limited",
    industry: "",
  });

  const fetchClients = async () => {
    try {
      setLoading(true);
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("http://localhost:8000/clients", {
        headers: { Authorization: `Bearer ${session?.access_token}` }
      });
      if (!res.ok) throw new Error("Failed to fetch clients");
      const data = await res.json();
      setClients(data);
    } catch (e) {
      console.error(e);
      toast({ title: "Error", description: "Failed to load clients.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
  }, []);

  const handleCreateClient = async () => {
    try {
      setSaving(true);
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("http://localhost:8000/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`
        },
        body: JSON.stringify(formData)
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || "Failed to create client");
      }

      toast({ title: "Success", description: "Client created successfully." });
      setModalOpen(false);
      setFormData({ name: "", pan_number: "", entity_type: "Private Limited", industry: "" });
      fetchClients();
    } catch (e: any) {
      toast({ title: "Creation Failed", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const filteredClients = clients.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.pan_number.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <Layout session={null}>
      <div className="py-8 bg-slate-50 min-h-screen">
        <div className="container mx-auto px-4 max-w-6xl">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="bg-slate-900 p-2.5 rounded-2xl shadow-xl">
                  <Users className="w-6 h-6 text-primary" />
                </div>
                <h1 className="text-4xl font-black uppercase tracking-tighter italic text-slate-900">Client Directory</h1>
              </div>
              <p className="text-muted-foreground text-xs font-bold uppercase tracking-widest pl-1">
                Manage firms and audit engagements
              </p>
            </div>

            <div className="flex gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input 
                  type="text" 
                  placeholder="Search by Name or PAN..." 
                  className="w-64 pl-10 pr-4 h-11 bg-white border border-slate-200 rounded-xl text-sm font-bold focus:outline-none focus:border-primary transition-colors"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
              <Button onClick={() => setModalOpen(true)} className="h-11 rounded-xl font-bold px-6 shadow-md shadow-primary/20">
                <Plus className="w-4 h-4 mr-2" /> New Client
              </Button>
            </div>
          </div>

          <Card className="border-none shadow-2xl shadow-slate-200/50 rounded-[2rem] overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/80">
                  <TableRow className="border-none hover:bg-transparent">
                    <TableHead className="text-[10px] font-black uppercase py-5 pl-8 text-slate-500">Client Details</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500">Entity Type</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500">Industry</TableHead>
                    <TableHead className="text-[10px] font-black uppercase text-slate-500 text-right pr-8">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={4} className="h-48 text-center">
                        <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                      </TableCell>
                    </TableRow>
                  ) : filteredClients.length > 0 ? (
                    filteredClients.map((client) => (
                      <TableRow 
                        key={client.id} 
                        className="group hover:bg-slate-50/50 cursor-pointer border-b border-slate-50 transition-colors"
                        onClick={() => navigate(`/clients/${client.id}`)}
                      >
                        <TableCell className="py-4 pl-8">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center shrink-0">
                              <Building2 className="w-5 h-5 text-slate-400 group-hover:text-primary transition-colors" />
                            </div>
                            <div className="flex flex-col">
                              <span className="font-black text-slate-900 text-sm uppercase truncate max-w-[300px]">{client.name}</span>
                              <span className="text-[10px] text-slate-500 font-mono font-bold mt-0.5 tracking-widest">PAN: {client.pan_number}</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full uppercase tracking-wider">
                            {client.entity_type}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-bold text-slate-600 uppercase">
                            {client.industry || "Not Specified"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right pr-8">
                          <Button variant="ghost" size="icon" className="text-slate-400 group-hover:text-primary transition-colors">
                            <ChevronRight className="w-5 h-5" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={4} className="h-48 text-center text-slate-400 text-xs font-bold uppercase tracking-widest">
                        No clients found in directory
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>

        </div>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-[500px] p-0 overflow-hidden rounded-[2rem] border-none shadow-2xl">
          <div className="bg-slate-900 p-6 text-white">
            <DialogTitle className="text-xl font-black uppercase italic tracking-tighter">Onboard Client</DialogTitle>
            <p className="text-xs text-slate-400 font-bold tracking-widest mt-1">Register a new entity for auditing</p>
          </div>
          <div className="p-6 space-y-4 bg-slate-50">
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Legal Entity Name</Label>
              <Input 
                value={formData.name} 
                onChange={e => setFormData({...formData, name: e.target.value})} 
                className="h-12 rounded-xl font-bold bg-white" 
                placeholder="ABC Private Limited" 
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">PAN Number</Label>
              <Input 
                value={formData.pan_number} 
                onChange={e => setFormData({...formData, pan_number: e.target.value.toUpperCase()})} 
                className="h-12 rounded-xl font-mono font-bold uppercase bg-white" 
                placeholder="ABCDE1234F" 
                maxLength={10}
              />
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Entity Structure</Label>
              <select 
                className="flex h-12 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-bold shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                value={formData.entity_type}
                onChange={e => setFormData({...formData, entity_type: e.target.value})}
              >
                <option value="Proprietorship">Proprietorship</option>
                <option value="Partnership">Partnership</option>
                <option value="LLP">LLP</option>
                <option value="Private Limited">Private Limited</option>
                <option value="Public Limited">Public Limited</option>
                <option value="Trust">Trust</option>
                <option value="Society">Society</option>
                <option value="Others">Others</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">Industry / Sector</Label>
              <Input 
                value={formData.industry} 
                onChange={e => setFormData({...formData, industry: e.target.value})} 
                className="h-12 rounded-xl font-bold bg-white" 
                placeholder="Manufacturing, IT, Trading, etc." 
              />
            </div>

            <div className="pt-4 flex justify-end gap-3">
              <Button variant="ghost" onClick={() => setModalOpen(false)} className="rounded-xl font-bold">Cancel</Button>
              <Button onClick={handleCreateClient} disabled={saving || !formData.name || formData.pan_number.length !== 10} className="rounded-xl font-bold px-8 shadow-md">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save Client"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Layout>
  );
}
