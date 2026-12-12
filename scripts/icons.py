import subprocess
import shutil
if not shutil.which('convert') and not shutil.which('magick'):
    subprocess.run(['sudo','apt-get','update'],check=True)
    subprocess.run(['sudo','apt-get','install','-y','imagemagick'],check=True)
cmd=shutil.which('magick') or shutil.which('convert')
for size in (192,512):
    subprocess.run([cmd,'-background','#281D24','-density','384','public/butterfly-v2.svg','-resize',f'{size}x{size}','-alpha','remove','-alpha','off',f'PNG24:public/butterfly-{size}.png'],check=True)
