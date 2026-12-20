import java.util.*;
import java.nio.charset.StandardCharsets;
import javax.swing.*;

/** IDV 7.1 single-view surface editor. All calls run on the Swing EDT. */
final class LiveProperties {
    private static Object call(Object target,String name,Object... args)throws Exception {
        return MicapsLive.call(target,name,args);
    }
    private static List<Object> legend(Object view)throws Exception {
        List<Object> layers=new ArrayList<>();
        for(Object c:(List<?>)call(view,"getControlsForLegend"))
            if(c.getClass().getName().equals("ucar.unidata.idv.control.ThreeDSurfaceControl"))layers.add(c);
        return layers;
    }
    // getControlsForLegend returns a copy. Keep non-surface slots fixed, moving all
    // displayables belonging to a surface together under ViewManager's own lock.
    static void swap(Object view,int index)throws Exception {
        var field=Class.forName("ucar.unidata.idv.ViewManager").getDeclaredField("displayInfos");
        field.setAccessible(true);
        @SuppressWarnings("unchecked") List<Object> infos=(List<Object>)field.get(view);
        synchronized(infos){
            var target=legend(view);
            Collections.swap(target,index,index+1);
            var groups=new IdentityHashMap<Object,List<Object>>();
            for(Object c:target)groups.put(c,new ArrayList<>());
            var slots=new ArrayList<Integer>();
            for(int i=0;i<infos.size();i++){
                var group=groups.get(call(infos.get(i),"getDisplayControl"));
                if(group!=null){group.add(infos.get(i));slots.add(i);}
            }
            var before=new ArrayList<>(infos);
            int n=0;
            for(Object c:target)for(Object info:groups.get(c))infos.set(slots.get(n++),info);
            if(!legend(view).equals(target)){Collections.copy(infos,before);throw new IllegalStateException();}
        }
        call(view,"fillLegendsLater");
    }
    static void showOrder(Object view)throws Exception {
        var window=new JFrame("MICAPS · IDV 图例顺序");
        var rows=new JPanel();rows.setLayout(new BoxLayout(rows,BoxLayout.Y_AXIS));
        window.add(rows);
        Runnable refresh=new Runnable(){public void run(){try{
            rows.removeAll();var layers=legend(view);
            for(int i=0;i<layers.size();i++){
                int index=i;Object layer=layers.get(i);
                var button=new JButton("下移 · "+call(call(layer,"getDataChoice"),"getName"));
                button.setEnabled(i+1<layers.size());
                button.addActionListener(e->{try{if(legend(view).equals(layers))swap(view,index);run();}
                    catch(Exception err){JOptionPane.showMessageDialog(window,"图例更新失败");}});
                rows.add(button);
            }
            window.pack();
        }catch(Exception err){window.dispose();}}};
        refresh.run();window.setVisible(true);
        var timer=new javax.swing.Timer(500,null);
        timer.addActionListener(e->{if(!window.isDisplayable())timer.stop();else if(!window.isActive())refresh.run();});timer.start();
    }
    private static double[] matrix(Object projection)throws Exception {
        double[] m=((double[])call(projection,"getMatrix")).clone();
        if(m.length!=16||Arrays.stream(m).anyMatch(v->!Double.isFinite(v)))throw new IllegalArgumentException();
        return m;
    }
    static String edit(Object view,List<Object> layers,String command)throws Exception {
        var order=legend(view);
        if(order.size()!=layers.size()||!order.containsAll(layers))throw new IllegalArgumentException();
        Object projection=call(view,"getProjectionControl");
        double[] m=matrix(projection);
        if(command.matches("[xyz][+-]")){
            int a=("xyz".indexOf(command.charAt(0))+1)%3,b=(a+1)%3;
            double angle=Math.toRadians(command.endsWith("+")?15:-15);
            for(int j=0;j<3;j++){
                double x=m[4*a+j],y=m[4*b+j];
                m[4*a+j]=Math.cos(angle)*x-Math.sin(angle)*y;
                m[4*b+j]=Math.sin(angle)*x+Math.cos(angle)*y;
            }
            call(projection,"setMatrix",m);
        }else if(command.matches("swap:[0-9]{1,2}:[0-9]{1,2}")){
            String[] parts=command.split(":");int i=order.indexOf(layers.get(Integer.parseInt(parts[1])));
            if(order.get(i+1)!=layers.get(Integer.parseInt(parts[2])))throw new IllegalArgumentException();
            swap(view,i);
        }else if(command.matches("(warm|cool):[0-9]{1,2}")){
            Object c=layers.get(Integer.parseInt(command.split(":")[1]));
            boolean warm=command.startsWith("warm");
            float[][] rgb={{0f,1f,1f},{0f,.5f,1f},{0f,0f,.25f}};
            if(!warm)Collections.reverse(Arrays.asList(rgb));
            Object table=Class.forName("ucar.unidata.util.ColorTable").getConstructor(String.class,String.class,float[][].class)
                .newInstance(warm?"MICAPS-Warm":"MICAPS-Cool","MICAPS",rgb);
            call(c,"setColorTable",table);
        }else if(!command.equals("read"))throw new IllegalArgumentException();
        var result=new StringBuilder(Arrays.toString(matrix(projection)));
        for(Object c:legend(view)){
            Object table=call(c,"getColorTable");
            float[][] rgb=(float[][])call(table,"getTable");
            String name=String.valueOf(call(table,"getName"));
            if(name.length()>256||rgb.length<3||rgb.length>4||rgb[0].length<1||rgb[0].length>4096)throw new IllegalStateException();
            for(float[] row:rgb){
                if(row.length!=rgb[0].length)throw new IllegalStateException();
                for(float v:row)if(!Float.isFinite(v)||v<0||v>1)throw new IllegalStateException();
            }
            result.append('\n').append(layers.indexOf(c)).append(':')
                .append(Base64.getEncoder().encodeToString(name.getBytes(StandardCharsets.UTF_8))).append(':');
            for(int i=0;i<Math.min(32,rgb[0].length);i++){
                int k=i*(rgb[0].length-1)/Math.max(1,Math.min(31,rgb[0].length-1));
                for(float[] row:rgb)result.append(HexFormat.of().toHexDigits((byte)Math.round(row[k]*255)));
                if(rgb.length==3)result.append("ff");
            }
        }
        return result.toString();
    }
}
