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
        boolean gfs=args[2].equals("gfs");
        var names=gfs?List.of("Temperature_isobaric","Relative_humidity_isobaric"):List.of("field0","field1");
        Object pm=call(idv,"getPersistenceManager");
        if(reopen){call(pm,"decodeXmlFile",dir.resolve("edited.xidv").toString(),false);}
        else for(int i=1;i>=0;i--){
            call(idv,"makeDataSource",dir.resolve("sample"+i+".nc").toString(),"File.Grid",new Hashtable<>());
            Object src=((List<?>)call(idv,"getDataSources")).get(1-i);
            Object c=call(idv,"doMakeControl","isosurface",call(src,"findDataChoice",names.get(i)));
            if(c==null)throw new Exception("No display");
            while(!(boolean)call(c,"getHaveInitialized"))Thread.sleep(100);
            call(idv,"waitUntilDisplaysAreDone");
            call(c,"setDisplayVisibility",i==0);
            float[][] rgb={{0f,.25f,1f},{.25f,1f,0f},{1f,0f,.5f}};
            if(i==1)Collections.reverse(Arrays.asList(rgb));
            Object table=Class.forName("ucar.unidata.util.ColorTable").getConstructor(String.class,String.class,float[][].class).newInstance("MICAPS"+i,"Test",rgb);
            call(c,"setColorTable",table);
        }
        call(idv,"waitUntilDisplaysAreDone");
        var controls=(List<?>)call(idv,"getDisplayControls");
        System.out.println("sources="+((List<?>)call(idv,"getDataSources")).size()+" views="+((List<?>)call(call(idv,"getVMManager"),"getViewManagers")).size()+" controls="+controls.size());
        if(((List<?>)call(idv,"getDataSources")).size()!=2 || ((List<?>)call(call(idv,"getVMManager"),"getViewManagers")).size()!=1 || controls.size()!=3)throw new AssertionError("Workspace counts changed");
        Object view=((List<?>)call(call(idv,"getVMManager"),"getViewManagers")).get(0);
        Object projection=call(view,"getProjectionControl");
        if(!reopen){
            double[] m=((double[])call(projection,"getMatrix")).clone();
            for(int j=0;j<3;j++){double x=m[j];m[j]=-m[j+4];m[j+4]=x;}
            call(projection,"setMatrix",m);
        }
        Object animation=call(view,"getAnimation");
        if(!reopen&&!gfs)call(animation,"setCurrent",1);
        call(idv,"waitUntilDisplaysAreDone");
        if(reopen)MicapsLive.restore(idv,dir.resolve("edited.xidv"));
        System.out.println("matrix="+Arrays.toString((double[])call(projection,"getMatrix")));
        System.out.println("axis="+Arrays.toString((Object[])call(view,"getAnimationTimes"))+" frame="+call(animation,"getCurrent"));
        var order=new ArrayList<String>();
        for(Object c:(List<?>)call(view,"getControlsForLegend"))if(c.getClass().getName().endsWith("ThreeDSurfaceControl"))order.add((String)call(call(c,"getDataChoice"),"getName"));
        System.out.println("legend="+order);
        var seen=new HashSet<String>();
        for(Object c:controls){
            if(!c.getClass().getName().endsWith("ThreeDSurfaceControl"))continue;
            Object dc=call(c,"getDataChoice");
            System.out.println("layer="+call(dc,"getName")+" source="+call(call(dc,"getDataSource"),"getSources")+" visible="+call(c,"getDisplayVisibility")+" initialized="+call(c,"getHaveInitialized")+" value="+call(c,"getSurfaceValue"));
            String name=(String)call(dc,"getName");
            int i=names.indexOf(name);
            Object palette=call(c,"getColorTable");
            float[][] colors=(float[][])call(palette,"getTable");
            System.out.println("palette="+name+":"+call(palette,"getName")+":"+Arrays.deepToString(colors));
            var paths=(List<?>)call(call(dc,"getDataSource"),"getSources");
            if(i<0 || !seen.add(name) || paths.size()!=1 || !Files.isSameFile(Path.of(paths.get(0).toString()),dir.resolve("sample"+i+".nc"))
                || !(boolean)call(c,"getHaveInitialized") || (boolean)call(c,"getDisplayVisibility")!=(i==(reopen?1:0))
                || !Double.isFinite((double)call(c,"getSurfaceValue")) || (!gfs && (double)call(c,"getSurfaceValue")!=244.5+10*i))throw new AssertionError("Layer mismatch: "+name);
            if(reopen)call(c,"setDisplayVisibility",i==0);
        }
        if(seen.size()!=2)throw new AssertionError("Missing surface");
        String xml=(String)call(pm,"getBundleXml",true);
        // Files.writeString uses UTF-8; IDV's XML prolog may advertise Latin-1.
        xml=xml.replaceFirst("(?i)^(<\\?xml[^>]*encoding=[\"'])[^\"']+", "$1UTF-8");
        Files.writeString(dir.resolve(reopen?"returned.xidv":"original.xidv"),xml);
        if(!reopen){
            var bridge=MicapsLive.start(idv,args[3],code->{try{Files.writeString(dir.resolve("pair"),code);}catch(Exception e){throw new RuntimeException(e);}});
            double[] base=((double[])call(projection,"getMatrix")).clone();
            Files.createFile(dir.resolve("ready"));
            long deadline=System.nanoTime()+60_000_000_000L;
            while(!Files.exists(dir.resolve("observe"))){if(System.nanoTime()>deadline)throw new Exception("Browser timeout");Thread.sleep(100);}
            Thread.sleep(3000);
            for(Object c:controls)if(c.getClass().getName().endsWith("ThreeDSurfaceControl"))
                System.out.println("live="+call(call(c,"getDataChoice"),"getName")+":"+call(c,"getDisplayVisibility"));
            for(Object c:controls)if(c.getClass().getName().endsWith("ThreeDSurfaceControl"))call(c,"setDisplayVisibility",!(boolean)call(c,"getDisplayVisibility"));
            var current=new ArrayList<Object>();
            for(Object c:(List<?>)call(view,"getControlsForLegend"))if(c.getClass().getName().endsWith("ThreeDSurfaceControl"))current.add(c);
            for(int j=0;j<2;j++)if(!names.get(j).equals(call(call(current.get(j),"getDataChoice"),"getName")))throw new AssertionError("legend");
            Object changed=call(current.get(1),"getColorTable");
            if(!"MICAPS-Warm".equals(call(changed,"getName"))||!Arrays.deepEquals((float[][])call(changed,"getTable"),new float[][]{{0,1,1},{0,.5f,1},{0,0,.25f}}))throw new AssertionError("warm");
            double[] rotated=(double[])call(projection,"getMatrix");
            if(Math.abs(rotated[0]-base[0]*Math.cos(Math.PI/12)+base[4]*Math.sin(Math.PI/12))>1e-8)throw new AssertionError("rotation");
            call(projection,"setMatrix",base);
            call(current.get(1),"setColorTable",Class.forName("ucar.unidata.util.ColorTable").getConstructor(String.class,String.class,float[][].class).newInstance("NativeReverse","Test",new float[][]{{1,0},{0,1},{1,1}}));
            LiveProperties.swap(view,0);
            Files.createFile(dir.resolve("reverse"));Thread.sleep(3000);bridge.stop(0);
        }
    }
}
