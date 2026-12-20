import java.util.*;
import ucar.nc2.dt.grid.GridDataset;
import visad.Unit;

/** Private staging directory only. Metadata and regular lat/lon slices via IDV 7.1 libraries. */
public class MicapsGrid {
    static Unit parse(String text) throws Exception {
        return (Unit) Class.forName("ucar.unidata.data.DataUtil").getMethod("parseUnit",String.class).invoke(null,text);
    }
    static String quote(String s) {
        if(s==null)return "\"\"";
        return "\""+s.replace("\\","\\\\").replace("\"","\\\"").replace("\n","\\n").replace("\r","\\r").replace("\t","\\t")+"\"";
    }
    public static void main(String[] args) throws Exception {
        try (GridDataset ds = GridDataset.open(args[0])) {
            if(ds.getGrids().isEmpty())throw new IllegalArgumentException("No grid variables");
            boolean catalog=args.length>1&&args[1].equals("catalog");
            if(catalog){
                StringJoiner vars=new StringJoiner(",");
                for(var g:ds.getGrids()){
                    var cs=g.getCoordinateSystem();
                    if(cs.getProjection()==null&&!cs.isLatLon())continue;
                    StringJoiner times=new StringJoiner(","),levels=new StringJoiner(",");
                    for(var d:cs.getCalendarDates())times.add(quote(d.toString()));
                    var z=cs.getVerticalAxis();
                    if(z!=null)for(double value:z.getCoordValues())levels.add(Double.toString(value));
                    vars.add("{\"id\":"+quote(g.getShortName())+",\"name\":"+quote(g.getDescription())+",\"unit\":"+quote(g.getUnitsString())+",\"times\":["+times+"],\"levels\":["+levels+"],\"levelUnit\":"+quote(z==null?"":z.getUnitsString())+"}");
                }
                System.out.println("{\"variables\":["+vars+"]}");return;
            }
            boolean selected=args.length>=5;
            var grid=selected?ds.findGridByShortName(args[2]):ds.getGrids().get(0);
            if(grid==null||!selected&&ds.getGrids().size()!=1)throw new IllegalArgumentException("Select a field");
            var cs=grid.getCoordinateSystem();var dates=cs.getCalendarDates();
            int ti=selected?Integer.parseInt(args[3]):0,zi=selected?Integer.parseInt(args[4]):0;
            if((!selected&&!cs.isLatLon())||ti<0||ti>=Math.max(1,dates.size())||zi<0||zi>=Math.max(1,cs.getVerticalAxis()==null?1:cs.getVerticalAxis().getSize()))throw new IllegalArgumentException("Invalid grid selection");
            if(selected&&args[1].equals("volume")){
                var z=cs.getVerticalAxis();
                int nx=grid.getXDimension().getLength(),ny=grid.getYDimension().getLength();
                if(z==null||z.getSize()<2||z.getSize()>256||nx<2||ny<2||(long)nx*ny*z.getSize()>64000000)throw new IllegalArgumentException("Invalid volume dimensions");
                int nz=(int)z.getSize(),w=Math.min(nx,256),h=Math.min(ny,256);
                while(w*h*nz>400000){if(w>h)w--;else h--;}
                StringJoiner voxels=new StringJoiner(",");
                for(int k=0;k<nz;k++){
                    var plane=grid.readDataSlice(0,0,ti,k,-1,-1).reduce();
                    if(!Arrays.equals(plane.getShape(),new int[]{ny,nx}))throw new IllegalArgumentException("Inconsistent layers");
                    for(int y=0;y<h;y++)for(int x=0;x<w;x++){
                        int i=(int)Math.round(x*(nx-1d)/(w-1)),j=(int)Math.round(y*(ny-1d)/(h-1));
                        double v=plane.getDouble(j*nx+i);
                        voxels.add(!Double.isFinite(v)||grid.isMissingData(v)?"null":Double.toString(v));
                    }
                }
                System.out.printf(Locale.ROOT,"{\"field\":%s,\"unit\":%s,\"valid\":%s,\"projection\":%s,\"width\":%d,\"height\":%d,\"levels\":%s,\"levelUnit\":%s,\"values\":[%s]}%n",quote(grid.getShortName()),quote(grid.getUnitsString()),quote(dates.isEmpty()?"":dates.get(ti).toString()),quote(cs.isLatLon()?"Lat/Lon":cs.getProjection().getClass().getSimpleName()),w,h,Arrays.toString(z.getCoordValues()),quote(z.getUnitsString()),voxels);
                return;
            }
            var data=grid.readDataSlice(0,0,ti,zi,-1,-1).reduce();int[] shape=data.getShape();
            if(shape.length!=2||shape[0]<2||shape[1]<2||data.getSize()>12000000)throw new IllegalArgumentException("Invalid dimensions");
            int ny=shape[0],nx=shape[1];var first=cs.getLatLon(0,0);
            boolean curved=cs.getXHorizAxis().getRank()==2||cs.getYHorizAxis().getRank()==2;
            if(curved||!cs.isLatLon()){
                // Inverse sample NetCDF-Java projections on a bounded geographic output grid.
                var box=cs.getLatLonBoundingBox();
                int w=Math.min(nx,640),h=Math.min(ny,450);
                double west=box.getLonMin(),south=box.getLatMin(),sx=box.getWidth()/(w-1),sy=box.getHeight()/(h-1);
                if(!(sx>0&&sy>0&&sx<=360&&sy<=180))throw new IllegalArgumentException("Invalid projection extent");
                StringJoiner values=new StringJoiner(",");
                for(int y=0;y<h;y++)for(int x=0;x<w;x++){
                    int[] xy=cs.findXYindexFromLatLon(south+y*sy,west+x*sx,null);
                    double v=xy==null||xy[0]<0||xy[0]>=nx||xy[1]<0||xy[1]>=ny?Double.NaN:data.getDouble(xy[1]*nx+xy[0]);
                    values.add(!Double.isFinite(v)||grid.isMissingData(v)?"null":Double.toString(v));
                }
                System.out.printf(Locale.ROOT,"{\"field\":%s,\"unit\":%s,\"valid\":%s,\"lat\":%s,\"lon\":%s,\"dy\":%s,\"dx\":%s,\"width\":%d,\"height\":%d,\"wrap\":false,\"values\":[%s]}%n",quote(grid.getShortName()),quote(grid.getUnitsString()),quote(dates.isEmpty()?"":dates.get(ti).toString()),south,west,sy,sx,w,h,values);
                return;
            }
            double dx=cs.getLatLon(1,0).getLongitude()-first.getLongitude();if(dx< -180)dx+=360;
            double dy=cs.getLatLon(0,1).getLatitude()-first.getLatitude();
            if(dx<=0||dy==0)throw new IllegalArgumentException("Only eastward regular lat/lon axes supported");
            for(int i=0;i<nx;i++){
                double delta=cs.getLatLon(i,0).getLongitude()-first.getLongitude()-i*dx;
                if(Math.abs(delta-Math.rint(delta/360)*360)>0.01)throw new IllegalArgumentException("Nonuniform longitude");
            }
            for(int j=0;j<ny;j++)if(Math.abs(cs.getLatLon(0,j).getLatitude()-first.getLatitude()-j*dy)>0.01)throw new IllegalArgumentException("Nonuniform latitude");
            double base=0,scale=1;
            if(!selected){Unit from=parse(grid.getUnitsString()),to=parse(args[1]);base=to.toThis(0d,from);scale=to.toThis(1d,from)-base;}
            int sx=Math.max(1,(int)Math.round(1/dx)),sy=Math.max(1,(int)Math.round(1/Math.abs(dy)));
            int width=(nx+sx-1)/sx,height=(ny+sy-1)/sy;
            if((long)width*height>300000)throw new IllegalArgumentException("Output too large");
            StringJoiner values=new StringJoiner(",");
            for(int j=0;j<ny;j+=sy)for(int i=0;i<nx;i+=sx){double v=data.getDouble(j*nx+i);values.add(!Double.isFinite(v)||grid.isMissingData(v)?"null":Double.toString(Math.round((v*scale+base)*100)/100d));}
            boolean wrap=Math.abs(dx*nx-360)<0.01;
            System.out.printf(Locale.ROOT,"{\"field\":%s,\"unit\":%s,\"valid\":%s,\"lat\":%f,\"lon\":%f,\"dy\":%f,\"dx\":%f,\"width\":%d,\"height\":%d,\"wrap\":%s,\"values\":[%s]}%n",quote(grid.getShortName()),quote(selected?grid.getUnitsString():args[1]),quote(dates.isEmpty()?"":dates.get(ti).toString()),first.getLatitude(),first.getLongitude(),dy*sy,dx*sx,width,height,wrap,values);
        }
    }
}
