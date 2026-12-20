import java.nio.file.*;
import java.util.*;

// Test-only driver. The Python harness supplies a private directory of generated fixtures.
public class WorkspaceProbe {
    static Object call(Object o,String method,Object... args) throws Exception {
        for(var m:o.getClass().getMethods()) if(m.getName().equals(method)&&m.getParameterCount()==args.length){
            try{return m.invoke(o,args);}catch(IllegalArgumentException ignored){}
        }
        throw new NoSuchMethodException(method);
    }
    public static void main(String[] args){
        try{run(args);System.exit(0);}catch(Throwable ex){ex.printStackTrace();System.exit(1);}
    }
    static void run(String[] args)throws Exception{
        Path dir=Path.of(args[0]); boolean reopen=args[1].equals("reopen");
        String[] flags={"-userpath",dir.resolve(args[1]).toString(),"-nogui","-nooneinstance","-noerrorsingui","-noplugins","-nodefault"};
        Object idv=Class.forName("ucar.unidata.idv.DefaultIdv").getConstructor(String[].class).newInstance((Object)flags);
        while(!(boolean)call(idv,"getHaveInitialized"))Thread.sleep(100);
        Object pm=call(idv,"getPersistenceManager");
        if(reopen){call(pm,"decodeXmlFile",dir.resolve("edited.xidv").toString(),false);}
        else for(int i=0;i<2;i++){
            call(idv,"makeDataSource",dir.resolve("sample"+i+".nc").toString(),"File.Grid",new Hashtable<>());
            Object src=((List<?>)call(idv,"getDataSources")).get(i);
            Object c=call(idv,"doMakeControl","isosurface",call(src,"findDataChoice","field"+i));
            if(c==null)throw new Exception("No display");
            while(!(boolean)call(c,"getHaveInitialized"))Thread.sleep(100);
            call(idv,"waitUntilDisplaysAreDone");
            call(c,"setDisplayVisibility",i==0);
        }
        call(idv,"waitUntilDisplaysAreDone");
        var controls=(List<?>)call(idv,"getDisplayControls");
        System.out.println("sources="+((List<?>)call(idv,"getDataSources")).size()+" views="+((List<?>)call(call(idv,"getVMManager"),"getViewManagers")).size()+" controls="+controls.size());
        if(((List<?>)call(idv,"getDataSources")).size()!=2 || ((List<?>)call(call(idv,"getVMManager"),"getViewManagers")).size()!=1 || controls.size()!=3)throw new AssertionError("Workspace counts changed");
        var seen=new HashSet<String>();
        for(Object c:controls){
            if(!c.getClass().getName().endsWith("ThreeDSurfaceControl"))continue;
            Object dc=call(c,"getDataChoice");
            System.out.println("layer="+call(dc,"getName")+" source="+call(call(dc,"getDataSource"),"getSources")+" visible="+call(c,"getDisplayVisibility")+" initialized="+call(c,"getHaveInitialized")+" value="+call(c,"getSurfaceValue"));
            String name=(String)call(dc,"getName");
            int i=List.of("field0","field1").indexOf(name);
            var paths=(List<?>)call(call(dc,"getDataSource"),"getSources");
            if(i<0 || !seen.add(name) || paths.size()!=1 || !Files.isSameFile(Path.of(paths.get(0).toString()),dir.resolve("sample"+i+".nc"))
                || !(boolean)call(c,"getHaveInitialized") || (boolean)call(c,"getDisplayVisibility")!=(i==(reopen?1:0))
                || (double)call(c,"getSurfaceValue")!=244.5+10*i)throw new AssertionError("Layer mismatch: "+name);
            if(reopen)call(c,"setDisplayVisibility",i==0);
        }
        if(seen.size()!=2)throw new AssertionError("Missing surface");
        String xml=(String)call(pm,"getBundleXml",true);
        Files.writeString(dir.resolve(reopen?"returned.xidv":"original.xidv"),xml);
    }
}
