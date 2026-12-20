import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.FutureTask;
import java.util.regex.Pattern;
import javax.swing.*;

/** Local, opt-in adapter. No file, URL or XML input over HTTP. */
public final class MicapsLive {
    static Object call(Object target,String name,Object... args)throws Exception {
        for(var m:target.getClass().getMethods()) if(m.getName().equals(name)&&m.getParameterCount()==args.length){
            try{return m.invoke(target,args);}catch(IllegalArgumentException ignored){}
        }
        throw new NoSuchMethodException(name);
    }
    private static Object view(Object idv)throws Exception {
        var views=(List<?>)call(call(idv,"getVMManager"),"getViewManagers");
        if(views.size()!=1)throw new IllegalStateException("单视图工作空间限定");
        return views.get(0);
    }
    private static long[] axis(Object view)throws Exception {
        Object[] times=(Object[])call(view,"getAnimationTimes");
        if(times==null||times.length>4096)throw new IllegalStateException();
        long[] result=new long[times.length];
        for(int i=0;i<times.length;i++){
            double seconds=(double)call(times[i],"getValue");
            if(!Double.isFinite(seconds))throw new IllegalStateException();
            result[i]=Math.round(seconds*1000);
        }
        return result;
    }
    public static void restore(Object idv,Path trusted)throws Exception {
        if(Files.size(trusted)>4194304)return;
        var marker=Pattern.compile("<!--MICAPS-UTC-MS:(-?[0-9]{1,15})-->").matcher(Files.readString(trusted));
        if(!marker.find())return;
        long when=Long.parseLong(marker.group(1));if(marker.find())throw new IllegalStateException("重复时间标记");
        Object v=view(idv);long[] times=axis(v);int match=-1;
        for(int i=0;i<times.length;i++)if(times[i]==when){if(match>=0)throw new IllegalStateException("重复有效时间");match=i;}
        if(match<0)throw new IllegalStateException("有效时间不在当前时间轴");
        call(call(v,"getAnimation"),"setCurrent",match);
    }
    private static String exchange(Object idv,String request)throws Exception {
        Object v=view(idv),animation=call(v,"getAnimation");long[] times=axis(v);
        var controls=new TreeMap<String,Object>();
        for(Object c:(List<?>)call(idv,"getDisplayControls"))if(c.getClass().getName().equals("ucar.unidata.idv.control.ThreeDSurfaceControl")){
            String id=(String)call(c,"getUniqueId");
            if(id==null||id.isBlank()||id.length()>256||id.contains("\n")||controls.put(id,c)!=null)throw new IllegalStateException();
        }
        String[] parts=request.split("\n",2);
        String[] lines=parts[1].split("\n",-1);
        if(controls.isEmpty()||controls.size()>64||lines.length!=controls.size())throw new IllegalArgumentException();
        var seen=new HashSet<String>();
        for(String line:lines){
            String id=line.substring(1);
            if(!controls.containsKey(id)||!seen.add(id)||"?01".indexOf(line.charAt(0))<0)throw new IllegalArgumentException();
        }
        String properties=LiveProperties.edit(v,Arrays.stream(lines).map(s->controls.get(s.substring(1))).toList(),parts[0]);
        StringBuilder flags=new StringBuilder();
        for(String line:lines){
            Object c=controls.get(line.substring(1));
            if(line.charAt(0)!='?')call(c,"setDisplayVisibility",line.charAt(0)=='1');
            flags.append((boolean)call(c,"getDisplayVisibility")?'1':'0');
        }
        int current=(int)call(animation,"getCurrent");
        return flags+"\n"+(current>=0&&current<times.length?Long.toString(times[current]):"")+"\n"+properties;
    }
    public static HttpServer start(Object idv,String origin,java.util.function.Consumer<String> pair)throws Exception {
        if(!origin.matches("http://127\\.0\\.0\\.1:[0-9]{1,5}"))throw new IllegalArgumentException();
        String token=UUID.randomUUID().toString();
        var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),4);
        int port=server.getAddress().getPort();
        server.createContext("/sync",ex->{try(ex){
            var h=ex.getRequestHeaders();
            if(!origin.equals(h.getFirst("Origin"))||!("127.0.0.1:"+port).equals(h.getFirst("Host"))||!ex.getRequestURI().toString().equals("/sync")){ex.sendResponseHeaders(403,-1);return;}
            var out=ex.getResponseHeaders();out.set("Access-Control-Allow-Origin",origin);out.set("Cache-Control","no-store");
            if(ex.getRequestMethod().equals("OPTIONS")){out.set("Access-Control-Allow-Methods","POST");out.set("Access-Control-Allow-Headers","X-Micaps-Pair");ex.sendResponseHeaders(204,-1);return;}
            if(!ex.getRequestMethod().equals("POST")||!token.equals(h.getFirst("X-Micaps-Pair"))){ex.sendResponseHeaders(403,-1);return;}
            byte[] data=ex.getRequestBody().readNBytes(20001);if(data.length>20000){ex.sendResponseHeaders(413,-1);return;}
            String text=new String(data,StandardCharsets.UTF_8);
            FutureTask<String> task=new FutureTask<>(()->exchange(idv,text));SwingUtilities.invokeLater(task);
            byte[] response;
            try{response=task.get(2,java.util.concurrent.TimeUnit.SECONDS).getBytes(StandardCharsets.UTF_8);}catch(Exception err){task.cancel(false);ex.sendResponseHeaders(409,-1);return;}
            ex.sendResponseHeaders(200,response.length);ex.getResponseBody().write(response);
        }});
        server.start();pair.accept(port+":"+token);return server;
    }
    public static void main(String[] args)throws Exception {
        if(args.length!=1||!args[0].matches("http://127\\.0\\.0\\.1:[0-9]{1,5}"))throw new IllegalArgumentException("需要本机工作台来源");
        var chooser=new JFileChooser();if(chooser.showOpenDialog(null)!=JFileChooser.APPROVE_OPTION)return;
        Path file=chooser.getSelectedFile().toPath();
        if(!file.toString().toLowerCase(Locale.ROOT).endsWith(".xidv")||Files.size(file)>4194304)throw new IllegalArgumentException();
        if(JOptionPane.showConfirmDialog(null,"工作空间可能包含脚本和外部引用。仅打开自己制作或已核验的文件。信任并打开？","MICAPS",JOptionPane.YES_NO_OPTION)!=JOptionPane.YES_OPTION)return;
        String[] flags={"-nooneinstance","-noplugins","-nodefault","-bundle",file.toString()};
        Object idv=Class.forName("ucar.unidata.idv.DefaultIdv").getConstructor(String[].class).newInstance((Object)flags);
        while(!(boolean)call(idv,"getHaveInitialized"))Thread.sleep(100);
        call(idv,"waitUntilDisplaysAreDone");restore(idv,file);
        var server=start(idv,args[0],code->SwingUtilities.invokeLater(()->{
            var field=new JTextField(code);field.setEditable(false);
            JOptionPane.showMessageDialog(null,field,"复制配对码到本机 MICAPS；仅本次会话有效",JOptionPane.INFORMATION_MESSAGE);
        }));
        Object active=view(idv);
        SwingUtilities.invokeLater(()->{try{LiveProperties.showOrder(active);}catch(Exception e){e.printStackTrace();}});
        Runtime.getRuntime().addShutdownHook(new Thread(()->server.stop(0)));
    }
}
