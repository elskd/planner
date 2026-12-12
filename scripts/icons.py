import subprocess
for size in (192, 512):
    subprocess.run(['convert','-background','#281D24','-density','384','public/butterfly-v2.svg','-resize',f'{size}x{size}','-alpha','remove','-alpha','off',f'PNG24:public/butterfly-{size}.png'],check=True)
