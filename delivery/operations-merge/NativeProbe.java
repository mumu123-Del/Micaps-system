import java.util.ArrayList;

// Generate a trusted native object graph, never decode an uploaded file.
public class NativeProbe {
    static Object make(String type) throws Exception {
        return Class.forName("ucar.unidata." + type).getConstructor().newInstance();
    }
    public static void main(String[] args) throws Exception {
        Class.forName("ucar.unidata.util.LogUtil").getMethod("setTestMode",boolean.class).invoke(null,true);
        var controls = new ArrayList<Object>();
        for (boolean visible : new boolean[]{false,true}) {
            Object c = make("idv.control.ThreeDSurfaceControl");
            c.getClass().getMethod("setDisplayVisibility",boolean.class).invoke(c,visible);
            controls.add(c);
        }
        var encoder = make("xml.XmlEncoder");
        Class.forName("ucar.visad.VisADPersistence").getMethod("init",encoder.getClass()).invoke(null,encoder);
        String xml = (String)encoder.getClass().getMethod("toXml",Object.class,boolean.class).invoke(encoder,controls,true);
        System.out.println(xml);
        System.exit(0);
    }
}
